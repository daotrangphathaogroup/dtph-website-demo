'use client';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import type {PointerEvent} from 'react';
import {monthlyChartGeometry} from './chart-geometry';
export type MonthlyChartSeries={key:string;label:string;months:number[];color:string};
export default function MonthlyAreaChart({series,title='Thống kê theo tháng'}:{series:MonthlyChartSeries[];title?:string}){
 const root=useRef<HTMLElement>(null),[width,setWidth]=useState(960),[active,setActive]=useState<number|null>(null);
 useEffect(()=>{const element=root.current;if(!element)return;const observer=new ResizeObserver(entries=>setWidth(Math.max(240,Math.round(entries[0].contentRect.width))));observer.observe(element);return()=>observer.disconnect();},[]);
 const lines=useMemo(()=>{const scale=series.flatMap(item=>item.months);return series.map(item=>({...item,chart:monthlyChartGeometry(item.months,width,scale)}));},[series,width]);
 const chart=lines[0]?.chart??monthlyChartGeometry(Array(12).fill(0),width);
 const selected=active===null?undefined:chart.points[active];
 const anchorY=active===null?0:Math.min(...lines.map(line=>line.chart.points[active]?.y??chart.baseline),chart.baseline);
 const id=useId().replaceAll(':','');
 const labels=chart.points.map(point=>`Tháng ${point.month}: ${lines.map(line=>`${line.label} ${line.months[point.month-1]??0}`).join(', ')}`).join('; ');
 function inspect(event:PointerEvent<SVGSVGElement>){const bounds=event.currentTarget.getBoundingClientRect(),x=(event.clientX-bounds.left)/bounds.width*chart.width;setActive(Math.max(0,Math.min(11,Math.round((x-chart.left)/(chart.width-chart.left-chart.right)*11))));}
 return <figure ref={root} className="area-chart" onPointerLeave={()=>setActive(null)}>
  <svg viewBox={`0 0 ${chart.width} ${chart.height}`} role="img" tabIndex={0} aria-labelledby={`${id}-title ${id}-description`} onFocus={()=>setActive(0)} onBlur={()=>setActive(null)} onPointerMove={inspect} onPointerDown={inspect} onKeyDown={event=>{if(event.key==='Escape'){setActive(null);return;}if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();setActive(index=>event.key==='Home'?0:event.key==='End'?11:Math.max(0,Math.min(11,(index??0)+(event.key==='ArrowRight'?1:-1))));}}>
   <title id={`${id}-title`}>{title}</title><desc id={`${id}-description`}>{labels}. Dùng phím trái hoặc phải để xem từng tháng.</desc>
   <defs>{lines.map((line,index)=><linearGradient key={line.key} id={`${id}-fill-${index}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={line.color} stopOpacity={lines.length>1?'.15':'.35'}/><stop offset="100%" stopColor="var(--surface)" stopOpacity=".06"/></linearGradient>)}<pattern id={`${id}-dots`} width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r=".6" fill="var(--chart-stroke)" opacity=".12"/></pattern></defs>
   <g className="area-chart-grid" aria-hidden="true">
    {chart.ticks.map(tick=><g key={tick.value}><line x1={chart.left} x2={chart.width-chart.right} y1={tick.y} y2={tick.y}/><text x={chart.left-12} y={tick.y+4} textAnchor="end">{tick.value}</text></g>)}
    {chart.points.map(point=><g key={point.month}><line className="chart-vertical" x1={point.x} x2={point.x} y1="20" y2={chart.baseline}/>{(width>=480||(point.month-1)%2===0||point.month===12)&&<text x={point.x} y={chart.height-8} textAnchor="middle">T{point.month}</text>}</g>)}
   </g>
   <g className="chart-series-reveal">{lines.map((line,index)=><g key={line.key} data-series={line.key}><path d={line.chart.area} fill={`url(#${id}-fill-${index})`}/><path d={line.chart.area} fill={`url(#${id}-dots)`}/><path d={line.chart.line} className="area-chart-line" style={{stroke:line.color}} fill="none" vectorEffect="non-scaling-stroke"/></g>)}</g>
   <g className="area-chart-observations" aria-hidden="true">{lines.flatMap(line=>line.chart.points.filter(point=>point.count>0).map(point=><circle key={`${line.key}-${point.month}`} cx={point.x} cy={point.y} r="2.5" style={{stroke:line.color}}/>))}</g>
   {selected&&<g aria-hidden="true"><rect className="area-chart-selection" x={selected.x-12} y="20" width="24" height={chart.baseline-20} rx="8"/><line className="area-chart-marker" x1={selected.x} x2={selected.x} y1="20" y2={chart.baseline}/>{lines.map(line=><circle key={line.key} cx={selected.x} cy={line.chart.points[active!].y} r="4.5" className="area-chart-dot" style={{stroke:line.color,fill:'var(--surface)'}}/>)}</g>}
  </svg>
  {selected&&<output className="area-chart-tooltip" aria-live="polite" style={{left:`clamp(88px, ${(selected.x/chart.width)*100}%, calc(100% - 88px))`,top:anchorY+(anchorY<112?16:-16),transform:anchorY<112?'translateX(-50%)':'translate(-50%, -100%)'}}><span>Tháng {selected.month}</span>{lines.map(line=><div key={line.key}><i style={{background:line.color}}/><span>{line.label}</span><strong>{(line.months[active!]??0).toLocaleString('vi-VN')}</strong></div>)}{lines.length>1&&<div className="monthly-tooltip-total"><i aria-hidden="true"/><span>Tổng</span><strong>{lines.reduce((sum,line)=>sum+(line.months[active!]??0),0).toLocaleString('vi-VN')}</strong></div>}</output>}
  <figcaption className="chart-series-key">{lines.map(line=><span key={line.key}><i style={{background:line.color}}/>{line.label}</span>)}</figcaption>
 </figure>;
}
