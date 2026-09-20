require("dotenv").config();
const jwt = require("jsonwebtoken");
const JWT_SECRET = process.env.JWT_SECRET || "your_very_secret_key_123";

const token = jwt.sign({ department_id: "Admin" }, JWT_SECRET, { expiresIn: "1h" });

fetch("http://localhost:5000/api/employee-query", {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "Authorization": `Bearer ${token}`
  },
  body: JSON.stringify({ question: "hi" })
})
  .then(async r => {
    console.log("STATUS:", r.status);
    const text = await r.text();
    console.log("BODY:", text);
  })
  .catch(console.error);
