export function capacityState(room) {
  const capacity=room.capacity,occupied=room.occupied;
  if(!Number.isInteger(capacity)||capacity<0)throw new Error('Invalid capacity');
  if(occupied!==null&&(!Number.isInteger(occupied)||occupied<0||occupied>capacity))throw new Error('Invalid occupied count');
  if(capacity===0)return {capacity,occupied,available:0,fraction:null,label:'Not available',status:'This room is not available for seating.'};
  if(occupied===null)return {capacity,occupied:null,available:null,fraction:null,label:'Unknown',status:'Occupancy is unavailable. No availability estimate is shown.'};
  const fraction=occupied/capacity;
  return {capacity,occupied,available:capacity-occupied,fraction,label:`${Math.round(fraction*100)}%`,status:`${capacity-occupied} of ${capacity} seats available.`};
}
