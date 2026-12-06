import test from 'node:test';
import assert from 'node:assert/strict';
import { initializeApp, deleteApp } from 'firebase/app';
import { getAuth, connectAuthEmulator, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, doc, getDoc, getDocs, collection, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { firebaseConfig } from '../../src/firebase/config.ts';
import { getFirestoreDb } from '../../src/firebase/app.ts';
import { enableCloudMode, loadCloudState, saveCloudState, startCloudListeners, CloudConflictError, addCloudActivityVersion } from '../../src/state/cloud-store.ts';
import { fetchTeamRole, watchTeamRole } from '../../src/firebase/auth.ts';

const project = 'demo-outil-marie';
const base = `http://127.0.0.1:8088/v1/projects/${project}/databases/(default)/documents`;
firebaseConfig.projectId = project;
const alice = getFirestoreDb();
connectFirestoreEmulator(alice, '127.0.0.1', 8088, { mockUserToken: { sub: 'alice', email: 'alice@example.test' } });
const apps: ReturnType<typeof initializeApp>[] = [];
function client(uid: string | null) {
  const app = initializeApp({ projectId: project, apiKey: 'demo-key' }, uid || 'anonymous'); apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8088, uid ? { mockUserToken: { sub: uid, email: `${uid}@example.test` } } : {});
  return db;
}
const bob = client('bob');
const viewer = client('viewer');
const outsider = client('outsider');
const anonymous = client(null);
function value(v: any): any {
  if (v === null) return { nullValue: null };
  if (typeof v === 'string') return { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { doubleValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(value) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)])) } };
}
async function seed(path: string, data: any) {
  const response = await fetch(`${base}/${path}`, { method: 'PATCH', headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' }, body: JSON.stringify(value(data).mapValue) });
  assert.equal(response.ok, true, await response.text());
}
const user = { uid: 'alice', email: 'alice@example.test', role: 'full_access' as const };
async function waitUntil(predicate: () => boolean) {
  const deadline = Date.now() + 8000;
  while (!predicate() && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 25));
  assert.ok(predicate(), 'Expected real-time update before timeout');
}

test.beforeEach(async () => {
  const reset = await fetch(`http://127.0.0.1:8088/emulator/v1/projects/${project}/databases/(default)/documents`, { method: 'DELETE' });
  assert.ok(reset.ok);
  for (const [id, role] of [['alice','full_access'],['bob','full_access'],['viewer','dashboard_only']]) await seed(`allowed_users/${id}@example.test`, { role });
  await seed('config/settings', { rooms: [], departments: ['Initial'], _schema_version: 1 });
  await seed('activities/a', { id: 'a', name: 'Initial A' });
  await seed('activities/b', { id: 'b', name: 'Initial B' });
  enableCloudMode(user);
});
test.after(async () => { await Promise.all(apps.map(app => deleteApp(app))); });

test('server rules deny anonymous, non-member, invalid role and privilege escalation', async () => {
  for (const db of [anonymous, outsider]) await assert.rejects(getDocs(collection(db,'activities')), (e: any) => e.code === 'permission-denied');
  await seed('allowed_users/outsider@example.test', { role: 'admin-typo' });
  await assert.rejects(getDoc(doc(outsider,'activities/a')), (e: any) => e.code === 'permission-denied');
  await assert.rejects(setDoc(doc(bob,'allowed_users/bob@example.test'), {role:'full_access'}), (e: any) => e.code === 'permission-denied');
});
test('viewer can read but cannot alter any shared collection or another user preferences', async () => {
  assert.ok((await getDoc(doc(viewer,'activities/a'))).exists());
  for (const path of ['activities/a','config/settings','recon_decisions/key','activity_versions/v1','user_prefs/alice']) {
    await assert.rejects(setDoc(doc(viewer,path), { value:'forbidden' }), (e: any) => e.code === 'permission-denied');
  }
  await setDoc(doc(viewer,'user_prefs/viewer'), {selected_year:'2026-2027'});
});
test('two editors can save different activities without overwriting each other', async () => {
  const state = (await loadCloudState())!;
  state.activities.find(a=>a.id==='a').name='Alice A';
  await Promise.all([saveCloudState(state), updateDoc(doc(bob,'activities/b'), {name:'Bob B'})]);
  assert.equal((await getDoc(doc(bob,'activities/a'))).data()?.name,'Alice A');
  assert.equal((await getDoc(doc(bob,'activities/b'))).data()?.name,'Bob B');
});
test('stale edits and stale deletion are rejected by the transaction', async () => {
  const state = (await loadCloudState())!;
  await updateDoc(doc(bob,'activities/a'), {name:'Bob wins'});
  state.activities.find(a=>a.id==='a').name='Stale Alice';
  await assert.rejects(saveCloudState(state), CloudConflictError);
  assert.equal((await getDoc(doc(bob,'activities/a'))).data()?.name,'Bob wins');
  enableCloudMode(user);
  const fresh=(await loadCloudState())!;
  await updateDoc(doc(bob,'activities/a'), {name:'Newer Bob'});
  fresh.activities=fresh.activities.filter(a=>a.id!=='a');
  await assert.rejects(saveCloudState(fresh), CloudConflictError);
  assert.equal((await getDoc(doc(bob,'activities/a'))).data()?.name,'Newer Bob');
});
test('settings fields merge independently and same-field conflicts are rejected', async () => {
  const state=(await loadCloudState())!;
  await updateDoc(doc(bob,'config/settings'), { rooms:[{name:'Bob room'}] });
  state.settings.departments=['Alice department'];
  await saveCloudState(state);
  const saved=(await getDoc(doc(bob,'config/settings'))).data()!;
  assert.equal(saved.rooms[0].name,'Bob room');
  assert.deepEqual(saved.departments,['Alice department']);
  enableCloudMode(user);
  const second=(await loadCloudState())!;
  await updateDoc(doc(bob,'config/settings'), {departments:['Bob department']});
  second.settings.departments=['Stale department'];
  await assert.rejects(saveCloudState(second), CloudConflictError);
});
test('back-to-back saves are serialized and listeners ignore this tab echoes', async () => {
  const state=(await loadCloudState())!;
  const echoes: string[]=[];
  const stop=startCloudListeners({onActivity:(id)=>echoes.push(id),onSettings:()=>{},onBatchApplied:()=>{},onError:e=>{throw e;}});
  state.activities[0].name='First';
  const first=saveCloudState(state);
  state.activities[0].name='Second';
  const second=saveCloudState(state);
  await Promise.all([first,second]);
  await new Promise(resolve=>setTimeout(resolve,250));
  stop();
  assert.equal((await getDoc(doc(bob,'activities',state.activities[0].id))).data()?.name,'Second');
  assert.deepEqual(echoes,[]);
});
test('remote create update and delete reach the application listeners', async () => {
  await loadCloudState();
  const changes: Array<[string,any]>=[];
  const stop=startCloudListeners({onActivity:(id,data)=>changes.push([id,data]),onSettings:()=>{},onBatchApplied:()=>{},onError:e=>{throw e;}});
  await setDoc(doc(bob,'activities/c'), {id:'c',name:'Remote new'});
  await waitUntil(()=>changes.some(([id,a])=>id==='c'&&a?.name==='Remote new'));
  await updateDoc(doc(bob,'activities/c'), {name:'Remote edited'});
  await waitUntil(()=>changes.some(([id,a])=>id==='c'&&a?.name==='Remote edited'));
  await deleteDoc(doc(bob,'activities/c'));
  await waitUntil(()=>changes.some(([id,a])=>id==='c'&&a===null)); stop();
});
test('personal theme and fiscal period never modify shared settings', async () => {
  const state=(await loadCloudState())!;
  state.settings.theme='light'; state.selected_year='2026-2027';
  await saveCloudState(state);
  assert.equal((await getDoc(doc(bob,'config/settings'))).data()?.theme,undefined);
  const preferences=(await getDoc(doc(alice,'user_prefs/alice'))).data()!;
  assert.equal(preferences.personal_settings.theme,'light');
  assert.equal(preferences.selected_year,'2026-2027');
});
test('revoking membership notifies the role listener and blocks server reads', async () => {
  const roles: unknown[]=[];
  const who={email:user.email} as any;
  assert.equal(await fetchTeamRole(who),'full_access');
  const stop=watchTeamRole(who,role=>roles.push(role),e=>{throw e;});
  await waitUntil(()=>roles.includes('full_access'));
  const response=await fetch(`${base}/allowed_users/${user.email}`, {method:'DELETE',headers:{Authorization:'Bearer owner'}}); assert.ok(response.ok);
  await waitUntil(()=>roles.includes(null)); stop();
  await assert.rejects(getDocs(collection(alice,'activities')), (e:any)=>e.code==='permission-denied');
});

test('readonly application preferences do not attempt to save shared defaults', async () => {
  enableCloudMode({...user, role:'dashboard_only'});
  const state=(await loadCloudState())!;
  state.settings.departments=['Must not change'];
  state.settings.theme='light'; state.activities=[];
  await saveCloudState(state);
  assert.equal((await getDocs(collection(bob,'activities'))).size,2);
  assert.deepEqual((await getDoc(doc(bob,'config/settings'))).data()?.departments,['Initial']);
  assert.equal((await getDoc(doc(alice,'user_prefs/alice'))).data()?.personal_settings.theme,'light');
});

test('server-rejected writes never report success or create a history entry', async () => {
  const state=(await loadCloudState())!;
  state.activities[0].name='Forbidden change';
  await seed('allowed_users/alice@example.test', {role:'dashboard_only'});
  await assert.rejects(saveCloudState(state), (e:any)=>e.code==='permission-denied');
  await assert.rejects(addCloudActivityVersion({versionId:'rejected-history'}), (e:any)=>e.code==='permission-denied');
  assert.equal((await getDoc(doc(bob,'activities',state.activities[0].id))).data()?.name,'Initial A');
  assert.equal((await getDoc(doc(bob,'activity_versions/rejected-history'))).exists(),false);
});
test('authentication accepts a provisioned test account and rejects a wrong password', async () => {
  const app=initializeApp({projectId:project,apiKey:'demo-key'},'auth-test'); apps.push(app);
  const auth=getAuth(app); connectAuthEmulator(auth,'http://127.0.0.1:9098',{disableWarnings:true});
  const email=`test-${Date.now()}@example.test`;
  const created=await createUserWithEmailAndPassword(auth,email,'Test-emulator-only-123');
  await signOut(auth);
  await assert.rejects(signInWithEmailAndPassword(auth,email,'Incorrect-password'));
  const signed=await signInWithEmailAndPassword(auth,email,'Test-emulator-only-123');
  assert.equal(signed.user.uid,created.user.uid); await signOut(auth);
});

test('an empty shared workspace never imports or replaces the local database', async () => {
  for (const path of ['activities/a','activities/b','config/settings']) {
    const response=await fetch(`${base}/${path}`, {method:'DELETE',headers:{Authorization:'Bearer owner'}});
    assert.ok(response.ok);
  }
  const {dom}=await import('../dom-mock.ts');
  await import('../indexeddb-mock.ts');
  const state=await import('../../src/state/state.ts');
  const local={schema_version:1,settings:structuredClone(state.DEFAULT_CONFIG),activities:[{id:'local-only',name:'Local fictional record'}],favorites:[],selected_year:'2026-2027',selected_quarters:[1,2,3,4]};
  await state.saveAppStateToDb(local);
  try {
    await state.loadDatabase();
    assert.deepEqual(state.appState.activities,[]);
    assert.equal((await getDocs(collection(bob,'activities'))).size,0);
    assert.equal((await getDoc(doc(bob,'config/settings'))).exists(),false);
    assert.equal((await state.getAppStateFromDb()).activities[0].id,'local-only');
  } finally { dom.window.close(); }
});
