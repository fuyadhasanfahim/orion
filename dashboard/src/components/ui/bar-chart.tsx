"use client";

import * as React from "react";
import { SimpleTooltip } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface BarDatum {
  key: string;
  /** Shown under the axis (first / middle / last) and in the tooltip. */
  label: string;
  value: number;
}

/**
 * Single-series column chart (one hue, one axis — the title names the
 * series, so no legend). Bars grow from a zero line, so a negative day (e.g.
 * refunds only) drops below it. Every column is a full-height hover target
 * with a tooltip; a visually hidden table carries the same data for
 * assistive tech.
 */
export function BarChart({
  data,
  format,
  height = 176,
  ariaLabel,
}: {
  data: BarDatum[];
  format: (value: number) => string;
  height?: number;
  ariaLabel: string;
}) {
  const values = data.map((d) => d.value);
  const max = Math.max(0, ...values);
  const min = Math.min(0, ...values);
  const span = max - min || 1;
  // Where zero sits, measured from the top, as a fraction of the plot height.
  const zero = max / span;
  const ticks = min < 0 ? [max, 0, min] : [max, max / 2, 0];

  return (
    <figure className="space-y-2" aria-label={ariaLabel}>
      <div className="flex gap-2">
        {/* y-axis labels */}
        <div className="relative w-14 shrink-0 text-right text-[10px] text-muted-foreground" style={{ height }}>
          {ticks.map((t) => (
            <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: `${((max - t) / span) * 100}%` }}>
              {format(t)}
            </span>
          ))}
        </div>

        <div className="relative min-w-0 flex-1" style={{ height }} aria-hidden="true">
          {/* recessive gridlines */}
          {ticks.map((t) => (
            <div
              key={t}
              className={cn("absolute inset-x-0 border-t", t === 0 ? "border-border-strong" : "border-border/50 border-dashed")}
              style={{ top: `${((max - t) / span) * 100}%` }}
            />
          ))}

          <div className="absolute inset-0 flex gap-[2px]">
            {data.map((d) => {
              const h = (Math.abs(d.value) / span) * 100;
              const positive = d.value >= 0;
              return (
                <SimpleTooltip
                  key={d.key}
                  label={
                    <span className="tabular-nums">
                      <span className="text-muted-foreground">{d.label}</span> · {format(d.value)}
                    </span>
                  }
                >
                  <div className="group relative h-full min-w-0 flex-1 cursor-default">
                    {d.value !== 0 && (
                      <div
                        className={cn(
                          "absolute inset-x-0 bg-accent/70 transition-colors group-hover:bg-accent",
                          positive ? "rounded-t-[4px]" : "rounded-b-[4px]",
                        )}
                        style={
                          positive
                            ? { bottom: `${(1 - zero) * 100}%`, height: `${h}%` }
                            : { top: `${zero * 100}%`, height: `${h}%` }
                        }
                      />
                    )}
                  </div>
                </SimpleTooltip>
              );
            })}
          </div>
        </div>
      </div>

      {/* x-axis: first / middle / last */}
      {data.length > 0 && (
        <div className="ml-16 flex justify-between text-[10px] text-muted-foreground" aria-hidden="true">
          <span>{data[0]!.label}</span>
          {data.length > 2 && <span>{data[Math.floor((data.length - 1) / 2)]!.label}</span>}
          {data.length > 1 && <span>{data[data.length - 1]!.label}</span>}
        </div>
      )}

      {/* Wrapped: a <table> ignores sr-only's 1px box and would stretch the page. */}
      <div className="sr-only">
        <table>
          <caption>{ariaLabel}</caption>
          <tbody>
            {data.map((d) => (
              <tr key={d.key}>
                <th scope="row">{d.label}</th>
                <td>{format(d.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
