// Firebase setup for Zayumi Jewels (loaded on demand by app.js and admin.js).
// The web config below is public by design. Real protection comes from the Firestore security rules.
const cfg={apiKey:"AIzaSyBkPQlcfAWgyjbM3z_WPufZxsg5fnemwEo",authDomain:"zayumi-87d5f.firebaseapp.com",projectId:"zayumi-87d5f",storageBucket:"zayumi-87d5f.firebasestorage.app",messagingSenderId:"622921324196",appId:"1:622921324196:web:de26f3346ad2c5e175b831",measurementId:"G-5LPVQWBLHD"};
const B='https://www.gstatic.com/firebasejs/10.14.1/';
let _a,_f,_u;
const app=()=>_a||(_a=import(B+'firebase-app.js').then(m=>m.initializeApp(cfg)).catch(e=>{_a=null;throw e}));
export const fire=()=>_f||(_f=Promise.all([app(),import(B+'firebase-firestore.js')]).then(([a,f])=>({...f,db:f.getFirestore(a)})).catch(e=>{_f=null;throw e}));
export const authx=()=>_u||(_u=Promise.all([app(),import(B+'firebase-auth.js')]).then(([a,u])=>({...u,auth:u.getAuth(a)})).catch(e=>{_u=null;throw e}));
