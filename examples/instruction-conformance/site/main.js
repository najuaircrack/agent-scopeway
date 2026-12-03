import {capacityState} from '../app.mjs';

const response=await fetch('../data.json');
if(!response.ok)throw new Error('Fixture data could not be loaded');
const data=await response.json();
const select=document.querySelector('#room');
for(const room of data.rooms){const option=document.createElement('option');option.value=room.id;option.textContent=room.name;select.append(option);}

function render(){
  const room=data.rooms.find(room=>room.id===select.value),state=capacityState(room);
  document.querySelector('#room-title').textContent=room.name;
  document.querySelector('#status').textContent=state.status;
  for(const name of ['capacity','occupied','available'])document.querySelector('#'+name).textContent=state[name]===null?'Unknown':String(state[name]);
  document.querySelector('#fraction').textContent=state.label;
  const ring=document.querySelector('#used-ring');ring.hidden=state.fraction===null;ring.style.display=state.fraction===null?'none':'';
  ring.setAttribute('stroke-dasharray',state.fraction===null?'0 100':`${state.fraction*100} ${100-state.fraction*100}`);
  document.querySelector('#capacity-graphic').setAttribute('aria-label',state.fraction===null?state.status:`${state.occupied} of ${state.capacity} seats occupied; ${state.label}.`);
  document.querySelector('#recorded-at').textContent=`Fixture recorded ${data.asOf}. Unit: ${data.unit}.`;
}
select.addEventListener('change',render);
const details=document.querySelector('#room-details'),button=document.querySelector('#details-toggle');
button.addEventListener('click',()=>{details.hidden=!details.hidden;button.setAttribute('aria-expanded',String(!details.hidden));button.textContent=details.hidden?'View room details':'Hide room details';});
render();
