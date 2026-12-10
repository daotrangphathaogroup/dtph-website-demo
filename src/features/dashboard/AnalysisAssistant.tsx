'use client';
import {createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import type {ReactNode} from 'react';
import {MessageCircle} from 'lucide-react';
import {emptyDashboardFilters} from '../../lib/dashboard';
import type {DashboardFilters} from '../../lib/dashboard';
import type {AnalysisAction} from '../../lib/analysis';
import AnalysisChat from './AnalysisChat';
type Scope={filters:DashboardFilters;version:string;scopeLabel:string;onAction:(action:AnalysisAction)=>void};
const Context=createContext<{open:()=>void;register:(scope:Scope|null)=>void}|null>(null);
export function useAnalysisAssistant(scope:Scope){
 const assistant=useContext(Context),callback=useRef(scope.onAction);callback.current=scope.onAction;
 const register=assistant?.register,key=JSON.stringify([scope.filters,scope.version,scope.scopeLabel]);
 useEffect(()=>{if(!register)return;register({...scope,onAction:action=>callback.current(action)});return()=>register(null);},[register,key]); // Register only when the actual data scope changes.
 return assistant;
}
export default function AnalysisAssistant({enabled,version,onShowDashboard,children}:{enabled:boolean;version:string;onShowDashboard:()=>void;children:ReactNode}){
 const [scope,setScope]=useState<Scope|null>(null),[open,setOpen]=useState(false);const queued=useRef<AnalysisAction|null>(null);
 const register=useCallback((next:Scope|null)=>{setScope(next);if(next&&queued.current){const action=queued.current;queued.current=null;next.onAction(action);}},[]);
 const active=scope??{filters:emptyDashboardFilters,version,scopeLabel:'Cả ba chúng',onAction:(action:AnalysisAction)=>{queued.current=action;onShowDashboard();}};
 return <Context.Provider value={enabled?{open:()=>setOpen(true),register}:null}>{children}{enabled&&<>
  <button type="button" hidden={open} className="ai-floating-button" aria-label="Mở trợ lý AI" onClick={()=>setOpen(true)}><MessageCircle size={21}/><span>Hỏi AI</span></button>
  <AnalysisChat {...active} open={open} onClose={()=>setOpen(false)}/>
 </>}</Context.Provider>;
}
