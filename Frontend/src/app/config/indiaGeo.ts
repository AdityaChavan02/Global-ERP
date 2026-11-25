/** States, union territories and common cities for searchable dropdowns. A city that is not listed can still be typed. */

export const INDIA_STATES = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha",
  "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry",
];

export const CITIES_BY_STATE: Record<string, string[]> = {
  Maharashtra: [
    "Pune", "Pimpri-Chinchwad", "Mumbai", "Navi Mumbai", "Thane", "Nashik", "Nagpur", "Aurangabad (Chhatrapati Sambhajinagar)", "Solapur", "Kolhapur", "Satara", "Sangli",
    "Ahmednagar (Ahilyanagar)", "Latur", "Jalgaon", "Dhule", "Amravati", "Akola", "Nanded", "Ratnagiri", "Baramati", "Lonavala", "Talegaon", "Chakan", "Bhosari", "Hadapsar", "Shirur", "Ranjangaon",
  ],
  Karnataka: ["Bengaluru", "Mysuru", "Hubballi", "Belagavi", "Mangaluru", "Davangere", "Ballari"],
  Gujarat: ["Ahmedabad", "Surat", "Vadodara", "Rajkot", "Gandhinagar", "Bhavnagar"],
  "Tamil Nadu": ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem", "Tirunelveli"],
  Telangana: ["Hyderabad", "Warangal", "Nizamabad", "Karimnagar"],
  "Madhya Pradesh": ["Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain"],
  Rajasthan: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer"],
  "Uttar Pradesh": ["Lucknow", "Kanpur", "Noida", "Ghaziabad", "Agra", "Varanasi", "Prayagraj"],
  Delhi: ["New Delhi", "Delhi"],
  Goa: ["Panaji", "Margao", "Vasco da Gama"],
  Kerala: ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur"],
  "West Bengal": ["Kolkata", "Howrah", "Durgapur", "Siliguri"],
  Haryana: ["Gurugram", "Faridabad", "Panipat", "Ambala"],
  Punjab: ["Ludhiana", "Amritsar", "Jalandhar", "Chandigarh"],
};

export const ALL_CITIES = Array.from(new Set(Object.values(CITIES_BY_STATE).flat())).sort();

export const NATIONALITIES = ["Indian", "Nepalese", "Bhutanese", "Bangladeshi", "Sri Lankan", "American", "British", "Other"];
export const COUNTRIES = ["India", "Nepal", "Bhutan", "Bangladesh", "Sri Lanka", "United States", "United Kingdom", "United Arab Emirates", "Other"];
export const MARITAL_STATUSES = ["Single", "Married", "Divorced", "Widowed"];
export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
