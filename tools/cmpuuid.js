const K='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function comp(uuid){const hex=uuid.replace(/-/g,'');let r=hex.slice(0,5);for(let i=5;i<32;i+=3){const v=parseInt(hex.slice(i,i+3),16);r+=K[v>>6]+K[v&63];}return r;}
const list={
 'Boot':'b0050001-1a2b-4c3d-9e4f-000000000001',
 'Types':'b0050002-1a2b-4c3d-9e4f-000000000002',
 'Game':'b0050003-1a2b-4c3d-9e4f-000000000003',
 'ConfigLoader':'b0050004-1a2b-4c3d-9e4f-000000000004',
 'Renderer':'b0050005-1a2b-4c3d-9e4f-000000000005',
 'Scene':'b0050006-1a2b-4c3d-9e4f-000000000006',
};
for(const [k,v] of Object.entries(list)) console.log(k+' '+v+' -> '+comp(v));
