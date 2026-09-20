import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding employee JSON fields...');

  const updates = [
    {
      EMPNO: 'EMP013',
      family:     [{"relation": "Father", "name": "Suresh Mehta", "dob": "1958-03-10", "occupation": "Retired Engineer"}, {"relation": "Mother", "name": "Sunita Mehta", "dob": "1962-07-22", "occupation": "Homemaker"}],
      education:  [{"degree": "B.E. Computer Science", "institution": "VJTI Mumbai", "year": "2011", "percentage": "74%"}],
      training:   [{"title": "Leadership Development", "institution": "XLRI Jamshedpur", "year": "2021"}],
      employment: [{"company": "Infosys Ltd", "designation": "Systems Engineer", "from": "2012-07-01", "to": "2016-03-31", "reason": "Career Growth"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}],
      references: [{"name": "Suresh Iyer", "designation": "Engineering Manager", "company": "Infosys Ltd", "phone": "9811001001"}, {"name": "Deepa Krishnan", "designation": "Tech Lead", "company": "HCL Technologies", "phone": "9811001002"}],
    },
    {
      EMPNO: 'EMP014',
      family:     [{"relation": "Spouse", "name": "Rahul Sharma", "dob": "1980-11-05", "occupation": "Business Owner"}, {"relation": "Father", "name": "Harish Sharma", "dob": "1955-04-14", "occupation": "Retired Teacher"}, {"relation": "Mother", "name": "Kamla Sharma", "dob": "1958-09-30", "occupation": "Homemaker"}],
      education:  [{"degree": "MBA (HR)", "institution": "Symbiosis Pune", "year": "2008", "percentage": "81%"}],
      training:   [{"title": "Data Analytics Bootcamp", "institution": "Coursera", "year": "2022"}],
      employment: [{"company": "Wipro Technologies", "designation": "HR Executive", "from": "2008-01-01", "to": "2013-06-30", "reason": "Better Package"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Punjabi", "read": true, "write": false, "speak": true}],
      references: [{"name": "Meena Joshi", "designation": "HR Director", "company": "Wipro Technologies", "phone": "9822002001"}, {"name": "Amit Bansal", "designation": "HR BP", "company": "Cognizant", "phone": "9822002002"}],
    },
    {
      EMPNO: 'EMP015',
      family:     [{"relation": "Spouse", "name": "Rina Das", "dob": "1976-02-18", "occupation": "Teacher"}, {"relation": "Son", "name": "Aditya Das", "dob": "2002-08-12", "occupation": "Student"}, {"relation": "Father", "name": "Bipin Das", "dob": "1948-06-01", "occupation": "Retired"}],
      education:  [{"degree": "B.Com", "institution": "St. Xavier's College Kolkata", "year": "1995", "percentage": "70%"}, {"degree": "CA", "institution": "ICAI", "year": "1999", "percentage": "Pass"}],
      training:   [{"title": "Project Management (PMP)", "institution": "PMI India", "year": "2020"}],
      employment: [{"company": "HDFC Bank", "designation": "Financial Analyst", "from": "2000-04-01", "to": "2008-12-31", "reason": "Relocation"}],
      languages:  [{"language": "Bengali", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Hindi", "read": true, "write": true, "speak": true}],
      references: [{"name": "Rajiv Sinha", "designation": "CFO", "company": "HDFC Bank", "phone": "9833003001"}, {"name": "Swati Gupta", "designation": "Finance Controller", "company": "ICICI Bank", "phone": "9833003002"}],
    },
    {
      EMPNO: 'EMP016',
      family:     [{"relation": "Father", "name": "Ramesh Kapoor", "dob": "1962-12-25", "occupation": "Businessman"}, {"relation": "Mother", "name": "Asha Kapoor", "dob": "1965-03-15", "occupation": "Homemaker"}],
      education:  [{"degree": "B.Tech Mechanical", "institution": "NIT Nagpur", "year": "2017", "percentage": "76%"}],
      training:   [{"title": "Advanced Excel & Power BI", "institution": "Internal L&D", "year": "2023"}],
      employment: [{"company": "Tata Motors", "designation": "Operations Coordinator", "from": "2018-06-01", "to": "2022-05-31", "reason": "Higher Role"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Marathi", "read": true, "write": true, "speak": true}],
      references: [{"name": "Nikhil Desai", "designation": "VP Operations", "company": "Tata Motors", "phone": "9844004001"}, {"name": "Pooja Nambiar", "designation": "Ops Manager", "company": "Mahindra", "phone": "9844004002"}],
    },
    {
      EMPNO: 'EMP017',
      family:     [{"relation": "Spouse", "name": "Meera Singh", "dob": "1991-05-20", "occupation": "Doctor"}, {"relation": "Daughter", "name": "Riya Singh", "dob": "2017-09-10", "occupation": "Student"}, {"relation": "Father", "name": "Balwant Singh", "dob": "1957-01-08", "occupation": "Farmer"}],
      education:  [{"degree": "BBA", "institution": "Christ University Bengaluru", "year": "2013", "percentage": "79%"}, {"degree": "MBA (Marketing)", "institution": "MDI Gurgaon", "year": "2015", "percentage": "84%"}],
      training:   [{"title": "Digital Marketing Fundamentals", "institution": "Google Skillshop", "year": "2022"}],
      employment: [{"company": "Hindustan Unilever", "designation": "Brand Executive", "from": "2014-03-01", "to": "2018-02-28", "reason": "Better Opportunity"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Tamil", "read": false, "write": false, "speak": true}],
      references: [{"name": "Ravi Shankar", "designation": "Marketing Head", "company": "HUL", "phone": "9855005001"}, {"name": "Kavya Reddy", "designation": "Brand Manager", "company": "P&G India", "phone": "9855005002"}],
    },
    {
      EMPNO: 'EMP018',
      family:     [{"relation": "Father", "name": "Tapan Roy", "dob": "1960-07-19", "occupation": "Professor"}, {"relation": "Mother", "name": "Mita Roy", "dob": "1963-11-02", "occupation": "Doctor"}],
      education:  [{"degree": "LLB", "institution": "Government Law College Mumbai", "year": "2014", "percentage": "72%"}, {"degree": "LLM", "institution": "NLS Bengaluru", "year": "2016", "percentage": "80%"}],
      training:   [{"title": "Contract Law Basics", "institution": "NALSAR University", "year": "2021"}],
      employment: [{"company": "Cyril Amarchand Mangaldas", "designation": "Legal Associate", "from": "2015-08-01", "to": "2020-07-31", "reason": "Work-Life Balance"}],
      languages:  [{"language": "Bengali", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}],
      references: [{"name": "Adv. Prakash Rao", "designation": "Senior Partner", "company": "Cyril Amarchand Mangaldas", "phone": "9866006001"}, {"name": "Nisha Menon", "designation": "Legal Head", "company": "Bajaj Finserv", "phone": "9866006002"}],
    },
    {
      EMPNO: 'EMP019',
      family:     [{"relation": "Spouse", "name": "Divya Patel", "dob": "1996-04-30", "occupation": "CA"}, {"relation": "Father", "name": "Jayesh Patel", "dob": "1961-08-14", "occupation": "Businessman"}, {"relation": "Mother", "name": "Hansa Patel", "dob": "1964-02-28", "occupation": "Homemaker"}],
      education:  [{"degree": "B.Tech IT", "institution": "Osmania University", "year": "2018", "percentage": "77%"}],
      training:   [{"title": "Cybersecurity Awareness", "institution": "EC-Council", "year": "2023"}],
      employment: [{"company": "TCS", "designation": "Network Engineer", "from": "2019-01-01", "to": "2022-12-31", "reason": "Career Growth"}],
      languages:  [{"language": "Gujarati", "read": true, "write": true, "speak": true}, {"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}],
      references: [{"name": "Arun Kumar", "designation": "IT Director", "company": "TCS", "phone": "9877007001"}, {"name": "Divya Pillai", "designation": "Cloud Architect", "company": "Wipro", "phone": "9877007002"}],
    },
    {
      EMPNO: 'EMP020',
      family:     [{"relation": "Father", "name": "Sunil Verma", "dob": "1968-10-05", "occupation": "Government Officer"}, {"relation": "Mother", "name": "Rekha Verma", "dob": "1971-06-17", "occupation": "Teacher"}],
      education:  [{"degree": "BBA", "institution": "Manipal University", "year": "2023", "percentage": "82%"}],
      training:   [{"title": "Sales Excellence Program", "institution": "Dale Carnegie", "year": "2022"}],
      employment: [{"company": "Reliance Retail", "designation": "Sales Executive", "from": "2022-06-01", "to": "2024-03-31", "reason": "Better Role"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Rajasthani", "read": false, "write": false, "speak": true}],
      references: [{"name": "Mohit Chadha", "designation": "National Sales Head", "company": "Reliance Retail", "phone": "9888008001"}, {"name": "Sunita Ahuja", "designation": "Regional Manager", "company": "Amazon India", "phone": "9888008002"}],
    },
    {
      EMPNO: 'EMP021',
      family:     [{"relation": "Spouse", "name": "Smitha Nair", "dob": "1988-03-22", "occupation": "Software Engineer"}, {"relation": "Son", "name": "Aryan Nair", "dob": "2015-12-01", "occupation": "Student"}, {"relation": "Father", "name": "Krishnan Nair", "dob": "1953-09-09", "occupation": "Retired"}],
      education:  [{"degree": "B.Com", "institution": "Gujarat University", "year": "2009", "percentage": "68%"}],
      training:   [{"title": "Office Administration Mastery", "institution": "NIIT", "year": "2020"}],
      employment: [{"company": "State Bank of India", "designation": "Clerk", "from": "2010-05-01", "to": "2015-04-30", "reason": "Private Sector Opportunity"}],
      languages:  [{"language": "Malayalam", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Hindi", "read": true, "write": false, "speak": true}],
      references: [{"name": "Gopal Krishnamurthy", "designation": "Branch Manager", "company": "SBI", "phone": "9899009001"}, {"name": "Latha Venkatesh", "designation": "Admin Head", "company": "LIC India", "phone": "9899009002"}],
    },
    {
      EMPNO: 'EMP022',
      family:     [{"relation": "Spouse", "name": "Vivek Malhotra", "dob": "1968-07-11", "occupation": "IAS Officer"}, {"relation": "Daughter", "name": "Naina Malhotra", "dob": "1998-04-03", "occupation": "Lawyer"}, {"relation": "Son", "name": "Kabir Malhotra", "dob": "2001-11-20", "occupation": "Student"}],
      education:  [{"degree": "B.Tech Electronics", "institution": "IIT Kharagpur", "year": "1994", "percentage": "88%"}, {"degree": "MBA", "institution": "IIM Ahmedabad", "year": "1996", "percentage": "90%"}],
      training:   [{"title": "Product Strategy & Roadmapping", "institution": "Pragmatic Institute", "year": "2021"}],
      employment: [{"company": "Flipkart", "designation": "Associate Product Manager", "from": "2000-09-01", "to": "2010-08-31", "reason": "Startup Experience"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}, {"language": "Malayalam", "read": true, "write": true, "speak": true}],
      references: [{"name": "Vikram Bose", "designation": "CPO", "company": "Flipkart", "phone": "9900010001"}, {"name": "Anjali Tiwari", "designation": "Product Director", "company": "Paytm", "phone": "9900010002"}],
    },
    {
      EMPNO: 'EMP023',
      family:     [{"relation": "Father", "name": "Manoj Choudhary", "dob": "1965-05-30", "occupation": "Shopkeeper"}, {"relation": "Mother", "name": "Geeta Choudhary", "dob": "1968-08-12", "occupation": "Homemaker"}],
      education:  [{"degree": "B.Des", "institution": "NID Ahmedabad", "year": "2022", "percentage": "85%"}],
      training:   [{"title": "UI/UX Design Principles", "institution": "Interaction Design Foundation", "year": "2023"}],
      employment: [{"company": "Zomato", "designation": "UI Designer", "from": "2023-01-01", "to": "2024-06-30", "reason": "Better Growth"}],
      languages:  [{"language": "Hindi", "read": true, "write": true, "speak": true}, {"language": "English", "read": true, "write": true, "speak": true}],
      references: [{"name": "Siddharth Malviya", "designation": "Design Lead", "company": "Zomato", "phone": "9911011001"}, {"name": "Rekha Shetty", "designation": "Creative Director", "company": "Swiggy", "phone": "9911011002"}],
    },
  ];

  for (const { EMPNO, ...data } of updates) {
    await prisma.employee.update({
      where: { EMPNO },
      data,
    });
    console.log(`  ✓ Updated JSON fields for ${EMPNO}`);
  }

  console.log('\nDone!');
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(async () => { await prisma.$disconnect(); });
