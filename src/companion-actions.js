// The smaller realms have their own HUD. Use the same labels and input
// routing as the walker's context bar; don't mask a vendor or the stele.
export function companionActions(parent,companion,signal,activate){
  const bar=document.createElement('div');
  bar.className='partner-actions';
  bar.hidden=true;
  bar.setAttribute('role','group');
  bar.setAttribute('aria-label','与妙依同行');
  const buttons=['X','Y','Z'].map(letter=>{
    const button=document.createElement('button'),kbd=document.createElement('kbd'),text=document.createElement('span');
    button.type='button';
    kbd.textContent=letter;
    button.setAttribute('aria-keyshortcuts',letter);
    button.append(kbd,' ',text);
    button.addEventListener('click',()=>activate('Key'+letter),{signal});
    bar.appendChild(button);
    return {button,text};
  });
  parent.appendChild(bar);
  return function update(hidden,primary){
    const prompt=!hidden&&companion.prompt();
    if(!prompt){
      if(!bar.hidden)bar.hidden=true;
      return false;
    }
    const labels=[primary||prompt.action,prompt.second,prompt.hug];
    buttons.forEach(({button,text},i)=>{
      if(button.hidden!==!labels[i])button.hidden=!labels[i];
      if(labels[i]&&text.textContent!==labels[i])text.textContent=labels[i];
    });
    if(bar.hidden)bar.hidden=false;
    if(bar.title!==(prompt.hint??''))bar.title=prompt.hint??'';
    return true;
  };
}
