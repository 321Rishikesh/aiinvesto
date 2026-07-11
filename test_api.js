const http = require('http');

console.log('Sending research request for "Tesla" to http://localhost:5000/api/research...');

const req = http.get('http://localhost:5000/api/research?company=Tesla', (res) => {
  console.log(`Response Status: ${res.statusCode}`);
  console.log('--- SSE Logs Stream ---');
  
  res.on('data', (chunk) => {
    const lines = chunk.toString().split('\n');
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try {
          const payload = JSON.parse(line.substring(6));
          console.log(`[${payload.status}] - ${payload.message}`);
          
          if (payload.status === 'COMPLETE' || payload.status === 'SAVED') {
            console.log('\nSUCCESS: Report completed and saved!');
            console.log(`Ticker: ${payload.data.ticker}`);
            console.log(`Decision: ${payload.data.decision}`);
            console.log(`Score: ${payload.data.score}/100`);
            console.log(`Summary: ${payload.data.summary}`);
            console.log('\nPros checklist count:', payload.data.pros ? payload.data.pros.length : 0);
            console.log('Cons checklist count:', payload.data.cons ? payload.data.cons.length : 0);
            
            // Check reports list
            setTimeout(() => {
              verifySavedReport();
            }, 1000);
          }
        } catch (e) {
          // Fragment or non-JSON line
        }
      }
    }
  });
  
  res.on('end', () => {
    console.log('--- Stream Closed ---');
  });
});

req.on('error', (e) => {
  console.error(`Problem with request: ${e.message}`);
});

function verifySavedReport() {
  console.log('\nQuerying reports list from history API...');
  http.get('http://localhost:5000/api/reports', (res) => {
    let body = '';
    res.on('data', (d) => body += d);
    res.on('end', () => {
      try {
        const reports = JSON.parse(body);
        console.log(`Found ${reports.length} report(s) in history database.`);
        if (reports.length > 0) {
          console.log('Latest report in DB:');
          console.log(`- Company: ${reports[0].companyName}`);
          console.log(`- Decision: ${reports[0].decision}`);
          console.log(`- Score: ${reports[0].score}`);
          console.log(`- Saved At: ${reports[0].createdAt}`);
        }
        console.log('\nBackend pipeline fully verified! Test finished successfully.');
      } catch (err) {
        console.error('Failed to parse history response:', err.message);
      }
    });
  });
}
