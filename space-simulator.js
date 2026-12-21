/* Rectangular floor packing. Items stay upright and never overlap or stack. */
(function(root){
  function dimensions(row){
    return [2,3,4].map(index=>{
      const value=Number(row[index]);
      return Number.isFinite(value)&&value>0&&value<=10000?value:0;
    });
  }

  function pack(rows,selected=0){
    const space=rows.find(row=>row[1]==='space');
    const [length,width,height]=space?dimensions(space):[0,0,0];
    const options=rows.filter(row=>row[1]==='option');
    const cargo=rows.filter(row=>row[1]==='cargo');
    const items=[...(options[selected]?[options[selected]]:[]),...cargo];
    const pieces=items.flatMap(row=>Array.from({length:Math.max(1,Math.min(20,Math.floor(Number(row[5])||1)))},()=>({name:row[0],role:row[1],size:dimensions(row)})));
    const unknown=pieces.filter(piece=>piece.size.some(value=>value<=0));
    const placed=[],unplaced=[];
    const volume=pieces.reduce((sum,piece)=>sum+piece.size.reduce((a,b)=>a*b,1),0)/1000;
    if(!length||!width||!height)return {length,width,height,volume,placed,unplaced,unknown,ready:false};
    const candidates=pieces.filter(piece=>!unknown.includes(piece)).sort((a,b)=>b.size[0]*b.size[1]-a.size[0]*a.size[1]);
    for(const piece of candidates){
      const [l,w,h]=piece.size;
      let position;
      const xs=[0,...placed.map(p=>p.x+p.length)].sort((a,b)=>a-b);
      const ys=[0,...placed.map(p=>p.y+p.width)].sort((a,b)=>a-b);
      if(h<=height){
        for(const y of ys){
          for(const x of xs){
            for(const [a,b] of [[l,w],[w,l]]){
              if(x+a>length||y+b>width)continue;
              if(placed.some(p=>x<p.x+p.length&&x+a>p.x&&y<p.y+p.width&&y+b>p.y))continue;
              position={...piece,x,y,length:a,width:b};
              break;
            }
            if(position)break;
          }
          if(position)break;
        }
      }
      if(position)placed.push(position);
      else unplaced.push(piece);
    }
    return {length,width,height,volume,placed,unplaced,unknown,ready:true,total:pieces.length,usedArea:placed.reduce((sum,p)=>sum+p.length*p.width,0)};
  }
  const api={pack};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.SpaceSimulator=api;
})(typeof globalThis==='object'?globalThis:this);
