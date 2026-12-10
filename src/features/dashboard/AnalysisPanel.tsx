'use client';
import {Sparkles,X} from 'lucide-react';
import {Button} from '../../components/ui/primitives';
import {analysisLabels} from '../../lib/analysis';
import type {AnalysisAction} from '../../lib/analysis';
import type {DashboardFilters} from '../../lib/dashboard';
import {useAnalysisAssistant} from './AnalysisAssistant';
export function AnalysisFilter({value,onClear}:{value:AnalysisAction;onClear:()=>void}){
 return value==='all'?null:<div className="analysis-filter" role="status"><span>Đang xem: {analysisLabels[value]}</span><Button variant="ghost" onClick={onClear}><X size={14}/>Bỏ lọc phân tích</Button></div>;
}
export default function AnalysisPanel(scope:{filters:DashboardFilters;version:string;scopeLabel:string;onAction:(action:AnalysisAction)=>void}){
 const assistant=useAnalysisAssistant(scope);
 return <Button className="analysis-trigger" disabled={!assistant} onClick={()=>assistant?.open()}><Sparkles size={16}/>Phân tích AI</Button>;
}
