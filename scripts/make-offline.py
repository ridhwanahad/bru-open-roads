"""Pack the already built Vite production bundle into an offline browser file."""
import pathlib,re,sys
D=pathlib.Path('dist');h=(D/'index.html').read_text()
js=list((D/'assets').glob('*.js'))[0].read_text()
css=list((D/'assets').glob('*.css'))[0].read_text()
data=(D/'data/bsb.json').read_text()
terrain=(D/'data/terrain.json').read_text()
h=re.sub(r'<script type="module"[^>]*src="[^"]+"[^>]*></script>',lambda m:'',h)
h=re.sub(r'<link rel="stylesheet"[^>]*href="[^"]+"[^>]*>',lambda m:'<style>'+css+'</style>',h)
h=h.replace('</head>','<script>const bruMap='+data.replace('</script','<\\/script')+';const bruTerrain='+terrain+';const originalFetch=window.fetch.bind(window);window.fetch=(a,b)=>typeof a==="string"&&a.endsWith("data/bsb.json")?Promise.resolve(new Response(JSON.stringify(bruMap),{headers:{"Content-Type":"application/json"}})):typeof a==="string"&&a.endsWith("data/terrain.json")?Promise.resolve(new Response(JSON.stringify(bruTerrain),{headers:{"Content-Type":"application/json"}})):originalFetch(a,b);</script></head>')
h=h.replace('</body>','<script type="module">'+js.replace('</script','<\\/script')+'</script></body>')
pathlib.Path(sys.argv[1] if len(sys.argv)>1 else 'BRU-Open-Roads-Offline.html').write_text(h)
