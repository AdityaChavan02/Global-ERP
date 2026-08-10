

async function test() {
  const payload = {
    employeeId: "EMP-1781", 
    employeeName: "contributor",
    employeeEmail: "N/A",
    status: "Active",
    assets: [
      {
        assetId: "1234E",
        assetName: "Server",
        assetType: "IT Asset",
        serialNumber: "3456werty",
        modelName: "fygh67",
        dateAssigned: "2026-06-27T00:00:00.000Z",
        dateExpires: "2026-06-30T00:00:00.000Z",
        warrantyDate: "2026-06-30T00:00:00.000Z",
        description: "GVHBJKN",
        condition: "Good",
        software: null,
        notes: ""
      }
    ]
  };

  try {
    const res = await fetch('http://localhost:5001/api/assets/assignments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    console.log("STATUS:", res.status);
    const text = await res.text();
    console.log("RESPONSE:", text);
  } catch(e) {
    console.log("ERROR:", e);
  }
}
test();
