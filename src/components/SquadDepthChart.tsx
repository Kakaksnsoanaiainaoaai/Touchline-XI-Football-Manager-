import { useEffect, useMemo, useRef, useState } from 'react';
import * as d3 from 'd3';
import { AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import {
  computeSquadDepthByPosition,
  type SquadDepthPositionSummary,
} from '../engine/tactics';
import type { Player, Position } from '../engine/types';

interface SquadDepthChartProps {
  players: Player[];
  onSelectPosition?: (position: Position) => void;
}

interface MetricDatum {
  key: 'ovr' | 'stamina';
  label: string;
  value: number;
  color: string;
}

export function SquadDepthChart({ players, onSelectPosition }: SquadDepthChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(640);
  const [hoveredPos, setHoveredPos] = useState<Position | null>(null);

  const depthData = useMemo(() => computeSquadDepthByPosition(players), [players]);

  const priorityPositions = useMemo(
    () => depthData.filter((d) => d.priority !== 'aman'),
    [depthData]
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) setContainerWidth(next);
    };

    updateWidth();

    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => updateWidth());
      observer.observe(el);
      return () => observer.disconnect();
    }

    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, []);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const width = Math.max(290, containerWidth);
    const isCompact = width < 440;
    const height = isCompact ? 210 : 236;
    const margin = {
      top: 30,
      right: isCompact ? 10 : 16,
      bottom: 34,
      left: isCompact ? 30 : 34,
    };
    const innerW = Math.max(180, width - margin.left - margin.right);
    const innerH = Math.max(110, height - margin.top - margin.bottom);

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', width)
      .attr('height', height);

    const g = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const x0 = d3
      .scaleBand<Position>()
      .domain(depthData.map((d) => d.position))
      .range([0, innerW])
      .paddingInner(isCompact ? 0.24 : 0.3)
      .paddingOuter(0.12);

    const x1 = d3
      .scaleBand<'ovr' | 'stamina'>()
      .domain(['ovr', 'stamina'])
      .range([0, x0.bandwidth()])
      .padding(0.16);

    const y = d3.scaleLinear().domain([0, 100]).range([innerH, 0]);

    // Horizontal gridlines
    const grid = g
      .append('g')
      .attr('class', 'grid-lines')
      .call(
        d3
          .axisLeft(y)
          .tickValues([25, 50, 75, 100])
          .tickSize(-innerW)
          .tickFormat(() => '')
      );
    grid.select('.domain').remove();
    grid
      .selectAll('line')
      .attr('stroke', '#1E293B')
      .attr('stroke-dasharray', '2,3');

    // Target 75 reference line
    const targetY = y(75);
    g.append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', targetY)
      .attr('y2', targetY)
      .attr('stroke', '#F59E0B')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '4,3')
      .attr('stroke-opacity', 0.55);

    // Y-axis
    const yAxis = g
      .append('g')
      .call(d3.axisLeft(y).tickValues([0, 25, 50, 75, 100]).tickSize(0));
    yAxis.select('.domain').remove();
    yAxis
      .selectAll('text')
      .attr('fill', '#94A3B8')
      .attr('font-size', '10px')
      .style('font-variant-numeric', 'tabular-nums');

    // X-axis
    const countMap = new Map(depthData.map((d) => [d.position, d.count]));
    const xAxis = g
      .append('g')
      .attr('transform', `translate(0,${innerH})`)
      .call(
        d3
          .axisBottom(x0)
          .tickSize(0)
          .tickPadding(10)
          .tickFormat((pos) => `${pos} (${countMap.get(pos) ?? 0})`)
      );
    xAxis.select('.domain').attr('stroke', '#334155');
    xAxis
      .selectAll('text')
      .attr('fill', '#E2E8F0')
      .attr('font-size', isCompact ? '10.5px' : '11.5px')
      .attr('font-weight', '700')
      .style('font-variant-numeric', 'tabular-nums');

    // Grouped bar containers
    const groups = g
      .selectAll<SVGGElement, SquadDepthPositionSummary>('g.position-group')
      .data(depthData, (d) => d.position)
      .join('g')
      .attr('class', 'position-group')
      .attr('data-position', (d) => d.position)
      .attr('transform', (d) => `translate(${x0(d.position) ?? 0},0)`)
      .style('cursor', onSelectPosition ? 'pointer' : 'default')
      .on('mouseenter', (_, d) => setHoveredPos(d.position))
      .on('mouseleave', () => setHoveredPos(null))
      .on('click', (_, d) => {
        if (onSelectPosition) onSelectPosition(d.position);
      });

    // Subtle highlight column for active hover or recruitment priority
    groups
      .append('rect')
      .attr('x', -4)
      .attr('y', 0)
      .attr('width', x0.bandwidth() + 8)
      .attr('height', innerH)
      .attr('rx', 6)
      .attr('fill', (d) =>
        hoveredPos === d.position
          ? 'rgba(255,255,255,0.05)'
          : d.priority === 'prioritas'
          ? 'rgba(244,63,94,0.06)'
          : 'transparent'
      );

    // Bars (OVR & Stamina)
    groups
      .selectAll<SVGRectElement, MetricDatum>('rect.depth-bar')
      .data((d): MetricDatum[] => [
        { key: 'ovr', label: 'OVR', value: d.avgOvr, color: '#10B981' },
        { key: 'stamina', label: 'Stamina', value: d.avgStamina, color: '#38BDF8' },
      ])
      .join('rect')
      .attr('class', 'depth-bar')
      .attr('data-metric', (m) => m.key)
      .attr('x', (m) => x1(m.key) ?? 0)
      .attr('y', (m) => y(m.value))
      .attr('width', x1.bandwidth())
      .attr('height', (m) => Math.max(2, innerH - y(m.value)))
      .attr('rx', 4)
      .attr('fill', (m) => m.color)
      .attr('fill-opacity', 0.92);

    // Value labels above each bar
    groups
      .selectAll<SVGTextElement, MetricDatum>('text.bar-value')
      .data((d): MetricDatum[] => [
        { key: 'ovr', label: 'OVR', value: d.avgOvr, color: '#6EE7B7' },
        { key: 'stamina', label: 'Stamina', value: d.avgStamina, color: '#7DD3FC' },
      ])
      .join('text')
      .attr('class', 'bar-value')
      .attr('x', (m) => (x1(m.key) ?? 0) + x1.bandwidth() / 2)
      .attr('y', (m) => Math.max(10, y(m.value) - 6))
      .attr('text-anchor', 'middle')
      .attr('fill', (m) => m.color)
      .attr('font-size', isCompact ? '9.5px' : '10.5px')
      .attr('font-weight', '700')
      .style('font-variant-numeric', 'tabular-nums')
      .text((m) => (m.key === 'stamina' ? `${m.value}%` : `${m.value}`));
  }, [depthData, containerWidth, hoveredPos, onSelectPosition]);

  return (
    <section
      data-testid="squad-depth-panel"
      aria-labelledby="squad-depth-heading"
      className="rounded-2xl border border-slate-800 bg-[#111A24] p-4 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h3 id="squad-depth-heading" className="text-sm font-semibold text-white">
            Kedalaman Skuad (Squad Depth)
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Rata-rata OVR dan stamina per posisi untuk memetakan sektor yang perlu rekrutmen.
          </p>
        </div>

        {/* Clean Unboxed Legend */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-emerald-500" aria-hidden="true" />
            <span>Rata-rata OVR</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-sm bg-sky-400" aria-hidden="true" />
            <span>Rata-rata Stamina</span>
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <span className="inline-block w-3 border-t border-dashed border-amber-400" aria-hidden="true" />
            <span>Target 75</span>
          </span>
          <span className="text-slate-400">
            {priorityPositions.length > 0
              ? `${priorityPositions.length} sektor perlu perhatian`
              : 'Semua lini seimbang'}
          </span>
        </div>
      </div>

      {/* Responsive D3 Chart Canvas */}
      <div ref={containerRef} className="w-full overflow-hidden">
        <svg
          ref={svgRef}
          data-testid="squad-depth-svg"
          role="img"
          aria-label="Grafik Kedalaman Skuad D3: rata-rata OVR dan stamina untuk GK, DEF, MID, dan FWD"
          className="block w-full h-auto"
        />
      </div>

      {/* Position Breakdown & Recruitment Signals */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {depthData.map((item) => {
          const statusColor =
            item.priority === 'prioritas'
              ? 'text-rose-400'
              : item.priority === 'pantau'
              ? 'text-amber-400'
              : 'text-emerald-400';

          const StatusIcon =
            item.priority === 'prioritas'
              ? AlertTriangle
              : item.priority === 'pantau'
              ? Info
              : CheckCircle2;

          return (
            <button
              key={item.position}
              type="button"
              data-testid={`depth-card-${item.position}`}
              data-priority={item.priority}
              onClick={() => onSelectPosition?.(item.position)}
              onMouseEnter={() => setHoveredPos(item.position)}
              onMouseLeave={() => setHoveredPos(null)}
              className={`text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                hoveredPos === item.position
                  ? 'border-emerald-500/60 bg-[#182330]'
                  : 'border-slate-800 bg-[#0B1117] hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white tabular-nums">
                  {item.position} · {item.label}
                </span>
                <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                  {item.count}/{item.recommendedCount} pemain
                </span>
              </div>

              <div className="mt-1.5 flex items-center gap-3 text-xs tabular-nums">
                <span className="text-emerald-400 font-bold">OVR {item.avgOvr}</span>
                <span aria-hidden="true" className="text-slate-600">·</span>
                <span className="text-sky-400 font-bold">Stamina {item.avgStamina}%</span>
              </div>

              <div className={`mt-1.5 flex items-center gap-1 text-[11px] font-semibold ${statusColor}`}>
                <StatusIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{item.statusLabel}</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5 truncate">{item.reason}</div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
