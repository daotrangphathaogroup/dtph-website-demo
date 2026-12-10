const colors=['#059f92','#3978d4','#aa63cb','#e49a29','#e2667e','#8290a3'];
export const teamColor=(team:string)=>colors[team==='unknown'?5:Number(team)-1]??colors[5];
