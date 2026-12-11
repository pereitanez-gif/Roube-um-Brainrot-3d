import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import Database from 'better-sqlite3';
import { Server } from 'socket.io';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const server = http.createServer(app);
const origin = process.env.PUBLIC_ORIGIN || 'http://localhost:3000';
const io = new Server(server, { cors: { origin, methods: ['GET','POST'] } });
const db = new Database(path.join(__dirname, 'game.sqlite'));
db.pragma('journal_mode = WAL');
db.exec(`
CREATE TABLE IF NOT EXISTS players (
 id TEXT PRIMARY KEY, username TEXT NOT NULL, cash REAL NOT NULL DEFAULT 100,
 rebirths INTEGER NOT NULL DEFAULT 0, base_id INTEGER, data TEXT NOT NULL DEFAULT '{}', updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS bases (id INTEGER PRIMARY KEY, owner_id TEXT UNIQUE, state TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS audit_log (id INTEGER PRIMARY KEY AUTOINCREMENT, actor TEXT, action TEXT NOT NULL, detail TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
`);
const count = db.prepare('SELECT COUNT(*) n FROM bases').get().n;
if (count !== 15) {
  db.transaction(() => {
    db.prepare('DELETE FROM bases').run();
    const ins = db.prepare('INSERT INTO bases(id) VALUES(?)');
    for (let i=1;i<=15;i++) ins.run(i);
  })();
}
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({ origin }));
app.use(express.json({ limit: '64kb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.includes('CHANGE-ME')) console.warn('AVISO: configure JWT_SECRET antes de publicar.');
const statements = {
 player: db.prepare('SELECT * FROM players WHERE id=?'),
 insertPlayer: db.prepare('INSERT OR IGNORE INTO players(id,username) VALUES(?,?)'),
 freeBase: db.prepare('SELECT id FROM bases WHERE owner_id IS NULL ORDER BY id LIMIT 1'),
 claimBase: db.prepare('UPDATE bases SET owner_id=? WHERE id=? AND owner_id IS NULL'),
 saveBase: db.prepare('UPDATE players SET base_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?'),
 savePlayer: db.prepare('UPDATE players SET cash=?,rebirths=?,data=?,updated_at=CURRENT_TIMESTAMP WHERE id=?'),
 releaseBase: db.prepare('UPDATE bases SET owner_id=NULL,state=? WHERE owner_id=?'),
 audit: db.prepare('INSERT INTO audit_log(actor,action,detail) VALUES(?,?,?)')
};
const online = new Map();
const events = new Map();
const now = () => Date.now();
const safeUser = p => ({ id:p.id, username:p.username, cash:p.cash, rebirths:p.rebirths, baseId:p.base_id, data:JSON.parse(p.data||'{}') });
function auth(req,res,next){
  try { const token=(req.headers.authorization||'').replace(/^Bearer\s+/i,''); req.admin=jwt.verify(token,JWT_SECRET); if(req.admin.role!=='owner') throw Error(); next(); }
  catch { res.status(401).json({error:'Autenticação administrativa necessária.'}); }
}
app.get('/api/health', (_req,res)=>res.json({ok:true,online:online.size,bases:15,serverTime:now()}));
app.get('/api/config', (_req,res)=>res.json({bases:15,rarities:['Comum','Incomum','Raro','Épico','Lendário','Mítico','Secreto'],mutations:{Dourado:2,Diamante:3,Fogo:4,Gelo:5,'Arco-íris':7,Galáxia:10,Cósmico:15}}));
app.post('/api/admin/login', async (req,res)=>{
  const {username,password}=req.body||{};
  if(!process.env.ADMIN_PASSWORD_HASH || !process.env.JWT_SECRET) return res.status(503).json({error:'Configure ADMIN_PASSWORD_HASH e JWT_SECRET no servidor.'});
  const ok=username===process.env.ADMIN_USERNAME && await bcrypt.compare(String(password||''),process.env.ADMIN_PASSWORD_HASH);
  if(!ok){ statements.audit.run(String(username||'unknown'),'login_failed',''); return res.status(401).json({error:'Credenciais inválidas.'}); }
  const token=jwt.sign({sub:username,role:'owner'},JWT_SECRET,{expiresIn:'2h'});
  statements.audit.run(username,'login',''); res.json({token,expiresIn:7200});
});
app.get('/api/admin/players',auth,(_req,res)=>res.json([...online.values()].map(p=>safeUser(statements.player.get(p.id)))));
app.post('/api/admin/message',auth,(req,res)=>{
  const message=String(req.body?.message||'').trim().slice(0,240); if(!message) return res.status(400).json({error:'Mensagem vazia.'});
  io.emit('globalMessage',{message,at:now()}); statements.audit.run(req.admin.sub,'global_message',message); res.json({ok:true});
});
app.post('/api/admin/event',auth,(req,res)=>{
  const allowed=['Fogo','Gelo','Galáxia','Arco-íris','Cósmico']; const name=String(req.body?.name||'');
  if(!allowed.includes(name)) return res.status(400).json({error:'Evento não permitido.'});
  const duration=Math.max(10,Math.min(900,Number(req.body?.duration)||120));
  const event={id:crypto.randomUUID(),name,startedAt:now(),endsAt:now()+duration*1000}; events.set(event.id,event); io.emit('worldEvent',event); statements.audit.run(req.admin.sub,'start_event',JSON.stringify(event)); res.json(event);
});
import crypto from 'node:crypto';

io.on('connection', socket=>{
  socket.on('join', ({id,username})=>{
    if(typeof id!=='string'||id.length>80||typeof username!=='string') return;
    let p=statements.player.get(id);
    if(!p){ statements.insertPlayer.run(id,username.slice(0,24)); p=statements.player.get(id); }
    if(p.base_id==null){
      const free=statements.freeBase.get();
      if(free){ statements.claimBase.run(id,free.id); statements.saveBase.run(free.id,id); p=statements.player.get(id); }
    }
    socket.data.playerId=id; online.set(id,{socketId:socket.id}); socket.join('world');
    socket.emit('welcome',{player:safeUser(p),baseCount:15,online:online.size});
    socket.broadcast.to('world').emit('playerJoined',{id,username:p.username});
    socket.emit('worldState',{players:[...online.keys()].filter(x=>x!==id).map(x=>({id:x,...(statements.player.get(x)?.base_id?{baseId:statements.player.get(x).base_id}:{})})),events:[...events.values()]});
    io.to('world').emit('onlineCount',online.size);
  });
  socket.on('move',pos=>{
    const id=socket.data.playerId; if(!id||!pos||![pos.x,pos.y,pos.z].every(Number.isFinite)) return;
    const prev=online.get(id); if(!prev) return;
    prev.position={x:Math.max(-100,Math.min(100,pos.x)),y:Math.max(0,Math.min(20,pos.y)),z:Math.max(-100,Math.min(100,pos.z))};
    socket.to('world').emit('playerMoved',{id,position:prev.position});
  });
  socket.on('requestPurchase',({price,brainrotId})=>{
    const id=socket.data.playerId,p=id&&statements.player.get(id); if(!p) return;
    // Server owns the balance mutation; client-supplied price is deliberately ignored.
    const catalog=globalThis.brainrotCatalog?.[brainrotId];
    if(!catalog) return socket.emit('actionResult',{ok:false,error:'Brainrot não reconhecido pelo servidor.'});
    if(p.cash<catalog.price) return socket.emit('actionResult',{ok:false,error:'Dinheiro insuficiente.'});
    const next=p.cash-catalog.price; statements.savePlayer.run(next,p.rebirths,p.data,id);
    io.to('world').emit('purchaseCommitted',{playerId:id,brainrotId,cash:next}); socket.emit('actionResult',{ok:true,cash:next});
  });
  socket.on('disconnect',()=>{
    const id=socket.data.playerId; if(!id)return; online.delete(id);
    statements.audit.run(id,'disconnect',''); io.to('world').emit('playerLeft',{id}); io.emit('onlineCount',online.size);
    // Base remains reserved for the returning account; no reassignment exploits.
  });
});
setInterval(()=>{ for(const [id,e] of events){ if(e.endsAt<=now()){events.delete(id);io.emit('worldEventEnded',{id,name:e.name});} } },1000).unref();
const port=Number(process.env.PORT)||3000;
server.listen(port,()=>console.log(`Brainrot backend listening on :${port}`));
