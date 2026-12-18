// Retries keep their identifier so a dropped acknowledgement cannot duplicate feedback.
(() => {
  const form=document.getElementById('feedbackForm'),result=document.getElementById('feedbackResult');
  let submission=null;
  form.addEventListener('input',()=>{submission=null;result.textContent=''});
  form.onsubmit=async e=>{
    e.preventDefault();
    const message=$('feedbackMessage').value.trim();
    if(!message){result.textContent='남기고 싶은 말을 적어 주세요.';return}
    submission??=crypto.randomUUID();
    const body=JSON.stringify({id:submission,reaction:$('feedbackReaction').value,message});
    $('feedbackSubmit').disabled=true;
    for(const field of form.querySelectorAll('select,textarea'))field.disabled=true;
    result.textContent='저장 중…';
    try{
      const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body});
      if(!response.ok || !(await response.json()).saved)throw Error();
      form.reset();submission=null;result.textContent='의견을 남겼어요. 고맙습니다.';
    }catch{result.textContent='저장하지 못했어요. 내용을 확인하고 다시 눌러 주세요.'}
    finally{for(const field of form.querySelectorAll('select,textarea'))field.disabled=false;$('feedbackSubmit').disabled=false}
  };
})();
