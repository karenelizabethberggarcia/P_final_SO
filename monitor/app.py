import time, platform, psutil
from flask import Flask, jsonify
app = Flask(__name__)
PAGE = '''<!DOCTYPE html><html lang='es'><head><meta charset='UTF-8'>
<title>Monitor del sistema</title>
<style>
body{font-family:Arial,sans-serif;background:#f4f6f8;max-width:640px;margin:30px auto}
.card{background:#fff;border-radius:10px;padding:14px;margin:12px 0;box-shadow:0 1px 4px #0002}
.bar{background:#e3e7ea;border-radius:6px;height:18px;overflow:hidden}
.fill{background:#c8102e;height:100%;width:0;transition:width .5s}
</style></head><body>
<h1>Monitor de recursos</h1><p id='host'></p>
<div class='card'>CPU: <b id='cpu'></b><div class='bar'><div class='fill' id='cpuB'></div></div></div>
<div class='card'>Memoria: <b id='mem'></b><div class='bar'><div class='fill' id='memB'></div></div></div>
<div class='card'>Disco: <b id='dsk'></b><div class='bar'><div class='fill' id='dskB'></div></div></div>
<div class='card'>Red: <b id='net'></b></div>
<script>
async function upd(){
  const d = await (await fetch('metrics')).json();
  host.textContent = d.host + ' | ' + d.cpu_cores + ' núcleos | uptime ' + d.uptime_min + ' min';
  cpu.textContent = d.cpu_pct + '%'; cpuB.style.width = d.cpu_pct + '%';
  mem.textContent = d.mem_pct + '% (' + d.mem_used_mb + '/' + d.mem_total_mb + ' MB)'; memB.style.width = d.mem_pct + '%';
  dsk.textContent = d.disk_pct + '%'; dskB.style.width = d.disk_pct + '%';
  net.textContent = 'enviado ' + d.net_sent_mb + ' MB / recibido ' + d.net_recv_mb + ' MB';
}
upd(); setInterval(upd, 2000);
</script></body></html>'''

@app.route('/')
def index():
    return PAGE

@app.route('/metrics')
def metrics():
    m = psutil.virtual_memory()
    n = psutil.net_io_counters()
    return jsonify(
        host=platform.node(),
        cpu_cores=psutil.cpu_count(),
        cpu_pct=psutil.cpu_percent(interval=0.3),
        mem_pct=m.percent,
        mem_used_mb=m.used // 1048576,
        mem_total_mb=m.total // 1048576,
        disk_pct=psutil.disk_usage('/').percent,
        net_sent_mb=n.bytes_sent // 1048576,
        net_recv_mb=n.bytes_recv // 1048576,
        uptime_min=int((time.time() - psutil.boot_time()) / 60)
    )
if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000)
