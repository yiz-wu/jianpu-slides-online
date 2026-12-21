// 检查提示词里的示例本身没有拍数、字数错误
const {expand}=require('./score.js'),fs=require('fs'),path=require('path');
for(const f of ['打谱提示词-中文.txt','prompt-trascrizione-italiano.txt']){
  const s=fs.readFileSync(path.join(__dirname,'..','prompts',f),'utf8');
  for(const m of s.matchAll(/```text\n([\s\S]*?)```/g)){
    let body=m[1];if(!/拍号/.test(body))body='标题: 示例\n调号: 1=C\n拍号: 4/4\n'+body;
    const e=expand(body);console.log(f,'|',e.order.join(' '),'| 警告',e.warn.length,e.warn.map(w=>w.k+JSON.stringify(w.p)).join(' '));
  }
}
