/** The remaining HR screens, one "English|Marathi|Hindi" per line. Drafted for native review. */
const PART_1 = `
Money or access|पैसे किंवा प्रवेश|पैसे या पहुँच
Choose a person to see and change what they can do.|व्यक्ती निवडा आणि त्यांना काय करता येईल ते पाहा व बदला.|व्यक्ति चुनें और देखें व बदलें कि वे क्या कर सकते हैं।
A new level applies the next time they sign in.|नवीन स्तर पुढील साइन इनपासून लागू होईल.|नया स्तर अगले साइन इन से लागू होगा।
No access changes yet.|अजून प्रवेशात बदल नाही.|अभी पहुँच में कोई बदलाव नहीं।
Junior / Intern|कनिष्ठ / प्रशिक्षणार्थी|जूनियर / इंटर्न
Senior manager|वरिष्ठ व्यवस्थापक|वरिष्ठ प्रबंधक
Search by name, department or code|नाव, विभाग किंवा कोडने शोधा|नाम, विभाग या कोड से खोजें
Email:|ईमेल:|ईमेल:
Temporary password:|तात्पुरता पासवर्ड:|अस्थायी पासवर्ड:
Shown once. Hand it over now.|एकदाच दाखवले जाते. आत्ताच द्या.|एक बार ही दिखेगा। अभी सौंप दें।
Probation / Trainee|परिविक्षा / प्रशिक्षणार्थी|परिवीक्षा / प्रशिक्षु
Contractor labour|कंत्राटी कामगार|ठेका मज़दूर
Project site|प्रकल्प स्थळ|परियोजना स्थल
Paid overtime for this person|या व्यक्तीला ओव्हरटाइमचे पैसे|इस व्यक्ति को ओवरटाइम भुगतान
Create a login for this person|या व्यक्तीसाठी लॉगिन तयार करा|इस व्यक्ति के लिए लॉगिन बनाएँ
Full name *|पूर्ण नाव *|पूरा नाम *
Job|काम|नौकरी
Department *|विभाग *|विभाग *
Date of joining *|रुजू तारीख *|जॉइनिंग तारीख *
Shift class|शिफ्ट प्रकार|शिफ्ट श्रेणी
Works at|कामाचे ठिकाण|काम की जगह
Pay and statutory|पगार आणि वैधानिक|वेतन और वैधानिक
Aadhaar|आधार|आधार
For example 12 or 10.|उदा. १२ किंवा १०.|जैसे 12 या 10।
Left blank, the company email is generated.|रिकामे ठेवल्यास कंपनी ईमेल तयार होतो.|खाली छोड़ने पर कंपनी ईमेल बन जाता है।
No advance on record.|आगाऊ रक्कम नोंदलेली नाही.|कोई अग्रिम दर्ज नहीं।
On|दिनांक|दिनांक
My advance|माझी आगाऊ रक्कम|मेरा अग्रिम
Only people with an advance|फक्त आगाऊ घेतलेल्या व्यक्ती|केवल अग्रिम वाले लोग
Given this month|या महिन्यात दिले|इस महीने दिया
Total given this month:|या महिन्यातील एकूण:|इस महीने कुल दिया:
With an advance|आगाऊ असलेले|अग्रिम वाले
Employees with an advance:|आगाऊ असलेले कर्मचारी:|अग्रिम वाले कर्मचारी:
Left to repay|परत करणे बाकी|चुकाना बाकी
Deduct from payslip|पगारातून कापा|वेतन से काटें
Name, EMPNO, department or designation|नाव, कर्मचारी क्र., विभाग किंवा पद|नाम, कर्मचारी सं., विभाग या पद
Tick to also take this amount out of the payslip|ही रक्कम पगारातूनही कापण्यासाठी खूण करा|यह राशि वेतन से भी काटने के लिए चुनें
Appointment letter for|नियुक्ती पत्र|नियुक्ति पत्र
Reporting to|यांना अहवाल|किसे रिपोर्ट करेंगे
Preview letter|पत्र पाहा|पत्र देखें
Name of manager|व्यवस्थापकाचे नाव|प्रबंधक का नाम
Arrears, counted|थकबाकी, मोजलेली|बकाया, गिना हुआ
Emp no.|कर्मचारी क्र.|कर्मचारी सं.
Brought forward|मागील शिल्लक|पिछला शेष
Days lost this month|या महिन्यात गमावलेले दिवस|इस महीने कटे दिन
Adjusted|समायोजित|समायोजित
Loss of pay left|बिनपगारी बाकी|बिना वेतन बाकी
Arrears left|थकबाकी शिल्लक|बकाया शेष
No one to show.|दाखवण्यासाठी कोणी नाही.|दिखाने के लिए कोई नहीं।
Earned|मिळवले|अर्जित
Lost|गमावले|गँवाया
None this financial year.|या आर्थिक वर्षात काही नाही.|इस वित्त वर्ष में कोई नहीं।
Search by name or employee no...|नाव किंवा कर्मचारी क्रमांकाने शोधा...|नाम या कर्मचारी संख्या से खोजें...
Promise|वचन|वादा
Part of|याचा भाग|इसका हिस्सा
Stopped:|बंद पडले:|रुका:
Not ready for a failure:|बिघाडासाठी तयारी नाही:|ख़राबी के लिए तैयार नहीं:
Raise:|कळवा:|बताएँ:
Date:|तारीख:|तारीख:
Punch In:|आत पंच:|पंच इन:
Punch Out:|बाहेर पंच:|पंच आउट:
Duration:|कालावधी:|अवधि:
Reconcile / Correct punches for|पंच जुळवा / दुरुस्त करा|पंच मिलाएँ / सुधारें
Avg:|सरासरी:|औसत:
Night:|रात्र:|रात:
Company / Dept|कंपनी / विभाग|कंपनी / विभाग
Loading attendance records for|हजेरी नोंदी लोड होत आहेत|उपस्थिति रिकॉर्ड लोड हो रहे हैं
No employees found matching filters.|निवडीनुसार कर्मचारी सापडले नाहीत.|फ़िल्टर से मेल खाता कोई कर्मचारी नहीं।
Download attendance|हजेरी डाउनलोड करा|उपस्थिति डाउनलोड करें
Companies|कंपन्या|कंपनियाँ
Search name, EMPNO, dept...|नाव, क्रमांक, विभाग शोधा...|नाम, संख्या, विभाग खोजें...
Missed or incomplete|चुकलेले किंवा अपूर्ण|छूटे या अधूरे
Half day / full day|अर्धा दिवस / पूर्ण दिवस|आधा दिन / पूरा दिन
Logged this month|या महिन्यातील नोंदी|इस महीने दर्ज
Devices|यंत्रे|मशीनें
Device users|यंत्रावरील व्यक्ती|मशीन के उपयोगकर्ता
Unmapped punches|न जुळलेले पंच|बिना मिलान पंच
Unenrolled staff|नोंदणी नसलेले कर्मचारी|बिना पंजीकरण कर्मचारी
Registered devices|नोंदणीकृत यंत्रे|पंजीकृत मशीनें
Serial|अनुक्रमांक|क्रम संख्या
Connection|जोडणी|कनेक्शन
Clock skew|घड्याळातील फरक|घड़ी का अंतर
No devices registered. Add the office eSSL device by its serial number.|यंत्र नोंदलेले नाही. कार्यालयातील eSSL यंत्र त्याच्या अनुक्रमांकाने जोडा.|कोई मशीन पंजीकृत नहीं। कार्यालय की eSSL मशीन उसकी क्रम संख्या से जोड़ें।
Re-pull roster|यादी पुन्हा घ्या|सूची फिर लें
Manual enroll-number overrides|हाताने नोंदणी क्रमांक बदल|हाथ से नामांकन संख्या बदलाव
Device code|यंत्र कोड|मशीन कोड
Users enrolled on a device|यंत्रावर नोंदलेल्या व्यक्ती|मशीन पर दर्ज लोग
Name on device|यंत्रावरील नाव|मशीन पर नाम
Resolves to|जुळते|मेल
No device roster captured yet. Use "Re-pull roster" on the device.|यंत्राची यादी अजून घेतलेली नाही. "यादी पुन्हा घ्या" वापरा.|मशीन की सूची अभी नहीं ली गई। "सूची फिर लें" का उपयोग करें।
Map to employee|कर्मचाऱ्याशी जोडा|कर्मचारी से जोड़ें
Punches with no employee|कर्मचारी नसलेले पंच|बिना कर्मचारी के पंच
Nothing unmapped. Every recorded punch resolved to an employee.|सर्व पंच कर्मचाऱ्यांशी जुळले आहेत.|सभी पंच कर्मचारियों से मिल गए हैं।
Active staff not on any device|कोणत्याही यंत्रावर नसलेले कर्मचारी|किसी मशीन पर न होने वाले कर्मचारी
Everyone active is enrolled on a device.|सर्व कार्यरत कर्मचारी यंत्रावर नोंदलेले आहेत.|सभी सक्रिय कर्मचारी मशीन पर दर्ज हैं।
Device IP address|यंत्राचा आयपी पत्ता|मशीन का आईपी पता
Port|पोर्ट|पोर्ट
Map device code|यंत्र कोड जोडा|मशीन कोड जोड़ें
Points this device code at an employee via an enrollment override.|हा यंत्र कोड कर्मचाऱ्याशी जोडतो.|यह मशीन कोड कर्मचारी से जोड़ता है।
Matched|जुळले|मेल हुआ
Employee exited|कर्मचारी सोडून गेले|कर्मचारी जा चुके
Device admin|यंत्र प्रशासक|मशीन एडमिन
No employee|कर्मचारी नाही|कोई कर्मचारी नहीं
The device name differs from the employee record|यंत्रावरील नाव कर्मचारी नोंदीपेक्षा वेगळे आहे|मशीन का नाम कर्मचारी रिकॉर्ड से अलग है
Search by EMPNO or name|क्रमांक किंवा नावाने शोधा|संख्या या नाम से खोजें
No policy documents published yet.|अजून धोरण कागदपत्रे प्रकाशित नाहीत.|अभी कोई नीति दस्तावेज़ प्रकाशित नहीं।
Authorised|मंजूर|अधिकृत
Publish a Policy Document|धोरण कागदपत्र प्रकाशित करा|नीति दस्तावेज़ प्रकाशित करें
All Policy Documents|सर्व धोरण कागदपत्रे|सभी नीति दस्तावेज़
Effective|लागू|प्रभावी
Retired|रद्द|निरस्त
Acknowledgment Audit Log|स्वीकृती नोंद|स्वीकृति लॉग
Signed As|या नावाने सही|इस नाम से हस्ताक्षर
Signed At|सही केल्याची वेळ|हस्ताक्षर का समय
IP Address|आयपी पत्ता|आईपी पता
Content Hash|मजकूर हॅश|सामग्री हैश
No acknowledgments recorded yet.|अजून स्वीकृती नोंद नाही.|अभी कोई स्वीकृति दर्ज नहीं।
Confirm that you have read version|ही आवृत्ती वाचल्याची खात्री करा|पुष्टि करें कि आपने यह संस्करण पढ़ा है
Review document|कागदपत्र वाचा|दस्तावेज़ देखें
Remind everyone who hasn't signed|सही न केलेल्यांना आठवण पाठवा|हस्ताक्षर न करने वालों को याद दिलाएँ
Your full name|तुमचे पूर्ण नाव|आपका पूरा नाम
You don't have access to Company Settings|तुम्हाला कंपनी सेटिंग्जचा प्रवेश नाही|आपको कंपनी सेटिंग्स की पहुँच नहीं है
Organization|संस्था|संगठन
Shift Profiles|शिफ्ट प्रकार|शिफ्ट प्रोफ़ाइल
Roster|कामाचे वेळापत्रक|ड्यूटी सूची
Company profile|कंपनी माहिती|कंपनी विवरण
Company name|कंपनीचे नाव|कंपनी का नाम
Logo URL|लोगो लिंक|लोगो लिंक
Employee code prefix|कर्मचारी कोड उपसर्ग|कर्मचारी कोड उपसर्ग
Work week|कामाचा आठवडा|कार्य सप्ताह
Default shift & attendance|मूळ शिफ्ट आणि हजेरी|डिफ़ॉल्ट शिफ्ट और उपस्थिति
Shift start|शिफ्ट सुरू|शिफ्ट शुरू
Shift end|शिफ्ट समाप्त|शिफ्ट समाप्त
Minimum daily hours|दररोज किमान तास|रोज़ न्यूनतम घंटे
Attendance day cutoff hour|हजेरी दिवस बदलण्याची वेळ|उपस्थिति दिन बदलने का समय
Code|कोड|कोड
No departments yet.|अजून विभाग नाहीत.|अभी कोई विभाग नहीं।
Shift profiles|शिफ्ट प्रकार|शिफ्ट प्रोफ़ाइल
Add shift profile|शिफ्ट प्रकार जोडा|शिफ्ट प्रोफ़ाइल जोड़ें
End|समाप्त|समाप्त
Crosses midnight|मध्यरात्र ओलांडते|आधी रात पार करती है
Min hours|किमान तास|न्यूनतम घंटे
No shift profiles yet.|अजून शिफ्ट प्रकार नाहीत.|अभी कोई शिफ्ट प्रोफ़ाइल नहीं।
Night|रात्रपाळी|रात
General|सर्वसाधारण|सामान्य
Start time|सुरू होण्याची वेळ|शुरू का समय
End time|संपण्याची वेळ|ख़त्म का समय
Min daily hours|दररोज किमान तास|रोज़ न्यूनतम घंटे
Assign / reassign a shift|शिफ्ट द्या / बदला|शिफ्ट दें / बदलें
Shift profile|शिफ्ट प्रकार|शिफ्ट प्रोफ़ाइल
One-off exception|एकदाचा अपवाद|एक बार का अपवाद
Clear employee|कर्मचारी काढा|कर्मचारी हटाएँ
Shift|शिफ्ट|शिफ्ट
Exception|अपवाद|अपवाद
Assigned by|कोणी दिले|किसने दिया
No roster entries for this range.|या काळात वेळापत्रक नोंदी नाहीत.|इस अवधि में कोई ड्यूटी प्रविष्टि नहीं।
Labor contractors|कामगार कंत्राटदार|श्रमिक ठेकेदार
Add contractor|कंत्राटदार जोडा|ठेकेदार जोड़ें
No contractors yet.|अजून कंत्राटदार नाहीत.|अभी कोई ठेकेदार नहीं।
Per man-day|प्रति मनुष्य-दिवस|प्रति श्रम-दिवस
OT per hour|ओव्हरटाइम प्रति तास|ओवरटाइम प्रति घंटा
Employees|कर्मचारी|कर्मचारी
Rate / man-day|दर / मनुष्य-दिवस|दर / श्रम-दिवस
OT rate / hour|ओव्हरटाइम दर / तास|ओवरटाइम दर / घंटा
This removes the contractor and exits all|यामुळे कंत्राटदार काढला जाईल आणि सर्व बाहेर होतील|इससे ठेकेदार हटेगा और सभी बाहर होंगे
Delete contractor|कंत्राटदार हटवा|ठेकेदार हटाएँ
Contact person|संपर्क व्यक्ती|संपर्क व्यक्ति
Rate per man-day|प्रति मनुष्य-दिवस दर|प्रति श्रम-दिवस दर
OT rate per hour|प्रति तास ओव्हरटाइम दर|प्रति घंटा ओवरटाइम दर
Billing summary|बिलाचा सारांश|बिल सारांश
Present days|हजर दिवस|उपस्थित दिन
No attendance in this range.|या काळात हजेरी नाही.|इस अवधि में उपस्थिति नहीं।
Total:|एकूण:|कुल:
Mon|सोम|सोम
Tue|मंगळ|मंगल
Wed|बुध|बुध
Thu|गुरु|गुरु
Fri|शुक्र|शुक्र
Sat|शनि|शनि
Sun|रवि|रवि
Select a shift|शिफ्ट निवडा|शिफ्ट चुनें
All employees|सर्व कर्मचारी|सभी कर्मचारी
Select a contractor|कंत्राटदार निवडा|ठेकेदार चुनें
Remove picture|फोटो काढून टाका|फ़ोटो हटाएँ
Camera|कॅमेरा|कैमरा
Take the picture|फोटो काढा|फ़ोटो लें
Department Emails|विभाग ईमेल|विभाग ईमेल
No email yet for:|यांचा ईमेल अजून नाही:|इनका ईमेल अभी नहीं:
No documents on file for this employee.|या कर्मचाऱ्याची कागदपत्रे नाहीत.|इस कर्मचारी के दस्तावेज़ नहीं हैं।
Download selected as a zip|निवडलेले झिप म्हणून डाउनलोड करा|चुने हुए ज़िप में डाउनलोड करें
Preparing preview...|पूर्वावलोकन तयार होत आहे...|पूर्वावलोकन बन रहा है...
Could not open this document.|हे कागदपत्र उघडता आले नाही.|यह दस्तावेज़ नहीं खुल सका।
Open in a new tab|नवीन टॅबमध्ये उघडा|नए टैब में खोलें
Previous|मागील|पिछला
Loading record...|नोंद लोड होत आहे...|रिकॉर्ड लोड हो रहा है...
In an emergency|आपत्कालीन स्थितीत|आपात स्थिति में
Personal Information|वैयक्तिक माहिती|निजी जानकारी
Office|कार्यालय|कार्यालय
Onsite|साइटवर|साइट पर
Shift Category / Class|शिफ्ट प्रकार / वर्ग|शिफ्ट श्रेणी / वर्ग
Statutory|वैधानिक|वैधानिक
Gross Monthly|मासिक एकूण|मासिक सकल
Net Take-Home|हातात येणारा पगार|हाथ में वेतन
Monthly Earnings|मासिक कमाई|मासिक आय
Gross Monthly Salary|मासिक एकूण पगार|मासिक सकल वेतन
Employer PF Contribution|कंपनीचा पीएफ हिस्सा|नियोक्ता पीएफ अंशदान
Total Monthly Deductions|एकूण मासिक कपात|कुल मासिक कटौती
Emergency Mobile|आपत्कालीन मोबाइल|आपातकालीन मोबाइल
Bank Account|बँक खाते|बैंक खाता
Passport No|पासपोर्ट क्र.|पासपोर्ट सं.
Basic Salary|मूळ पगार|मूल वेतन
Conveyance Allowance|प्रवास भत्ता|वाहन भत्ता
Medical Allowance|वैद्यकीय भत्ता|चिकित्सा भत्ता
Special / Flexi Allowance|विशेष / लवचिक भत्ता|विशेष / फ़्लेक्सी भत्ता
Employee ESI|कर्मचारी ईएसआय|कर्मचारी ईएसआई
Income Tax / TDS|आयकर / टीडीएस|आयकर / टीडीएस
Employee Details|कर्मचारी तपशील|कर्मचारी विवरण
Driving License|वाहन चालक परवाना|ड्राइविंग लाइसेंस
Edit Employee|कर्मचारी माहिती बदला|कर्मचारी संपादित करें
Select shift class|शिफ्ट प्रकार निवडा|शिफ्ट श्रेणी चुनें
Showing|दाखवत आहे|दिखा रहे हैं
Exited|सोडून गेले|जा चुके
Probation|परिविक्षा|परिवीक्षा
Office Staff|कार्यालय कर्मचारी|कार्यालय कर्मचारी
Search by name, EMPNO, or email...|नाव, क्रमांक किंवा ईमेलने शोधा...|नाम, संख्या या ईमेल से खोजें...
Download employee list|कर्मचारी यादी डाउनलोड करा|कर्मचारी सूची डाउनलोड करें
Loading payslips...|पगार पावत्या लोड होत आहेत...|वेतन पर्चियाँ लोड हो रही हैं...
No payslips generated for this employee yet.|या कर्मचाऱ्याची पगार पावती अजून तयार नाही.|इस कर्मचारी की वेतन पर्ची अभी नहीं बनी।
Issue and print|जारी करा आणि छापा|जारी करें और छापें
Card no.|कार्ड क्र.|कार्ड सं.
No cards issued yet.|अजून कार्ड दिलेली नाहीत.|अभी कोई कार्ड जारी नहीं।
Quantity|संख्या|मात्रा
Issued on|दिल्याची तारीख|जारी करने की तारीख
Record issue|वाटप नोंदवा|वितरण दर्ज करें
Remind those due|देय असलेल्यांना आठवण द्या|बाकी वालों को याद दिलाएँ
Replace by|या तारखेपर्यंत बदला|इस तारीख तक बदलें
Nothing recorded yet.|अजून काही नोंद नाही.|अभी कुछ दर्ज नहीं।
Due soon|लवकरच देय|जल्द देय
Replaced|बदलले|बदला गया
Nothing in the last 30 days.|गेल्या ३० दिवसांत काही नाही.|पिछले 30 दिनों में कुछ नहीं।
What was missing|काय नव्हते|क्या नहीं था
Log|नोंदवा|दर्ज करें
No non-compliance logged in the last 30 days.|गेल्या ३० दिवसांत नियमभंग नोंद नाही.|पिछले 30 दिनों में कोई उल्लंघन दर्ज नहीं।
Uniform|गणवेश|वर्दी
Safety shoes|सुरक्षा बूट|सुरक्षा जूते
Other protective item|इतर सुरक्षा साहित्य|अन्य सुरक्षा सामान
Who is it?|कोण आहे?|कौन है?
Uniform, Safety Shoes and ID Cards|गणवेश, सुरक्षा बूट आणि ओळखपत्र|वर्दी, सुरक्षा जूते और पहचान पत्र
Annual CTC *|वार्षिक सीटीसी *|वार्षिक सीटीसी *
Effective Date|लागू तारीख|प्रभावी तारीख
Reason for revision *|बदलाचे कारण *|संशोधन का कारण *
Statutory components:|वैधानिक घटक:|वैधानिक घटक:
Provident Fund|भविष्य निर्वाह निधी|भविष्य निधि
Salary Components|पगार घटक|वेतन घटक
Component|घटक|घटक
Calculation Type|गणना प्रकार|गणना प्रकार
Monthly Amount|मासिक रक्कम|मासिक राशि
Annual Amount|वार्षिक रक्कम|वार्षिक राशि
Net Salary|निव्वळ पगार|शुद्ध वेतन
Revision History|बदलांचा इतिहास|संशोधन इतिहास
No salary structure set yet.|पगार रचना अजून ठरलेली नाही.|वेतन ढाँचा अभी तय नहीं।
Flexi / Special Allowance|लवचिक / विशेष भत्ता|फ़्लेक्सी / विशेष भत्ता
Salary Template|पगार नमुना|वेतन साँचा
Checklist|तपासयादी|जाँच सूची
Interview|मुलाखत|साक्षात्कार
Exit|नोकरी सोडणे|निकास
No Dues|ना-देय|नो ड्यूज़
Settlement|हिशेब पूर्तता|निपटान
Would you rejoin Engineering Cluster Pune?|तुम्ही पुन्हा इंजिनिअरिंग क्लस्टर पुणे येथे रुजू व्हाल का?|क्या आप इंजीनियरिंग क्लस्टर पुणे में फिर शामिल होंगे?
Would you recommend it as a workplace?|काम करण्यासाठी तुम्ही ही जागा सुचवाल का?|क्या आप इसे काम की जगह के रूप में सुझाएँगे?
Why are you leaving?|तुम्ही का सोडत आहात?|आप क्यों छोड़ रहे हैं?
Reasons for leaving|सोडण्याची कारणे|छोड़ने के कारण
Other reason|इतर कारण|अन्य कारण
Please say what|कृपया काय ते सांगा|कृपया बताएँ क्या
In your words|तुमच्या शब्दांत|अपने शब्दों में
Would rejoin|पुन्हा रुजू होतील|फिर शामिल होंगे
Would recommend|इतरांना सुचवतील|सुझाएँगे
Start or open an exit|निर्गमन सुरू करा किंवा उघडा|निकास शुरू करें या खोलें
Last working day not set|शेवटचा कामाचा दिवस ठरलेला नाही|अंतिम कार्य दिवस तय नहीं
Last day|शेवटचा दिवस|आख़िरी दिन
Choose an employee|कर्मचारी निवडा|कर्मचारी चुनें
Which exits|कोणती निर्गमने|कौन से निकास
Search exits|निर्गमन शोधा|निकास खोजें
Search name|नाव शोधा|नाम खोजें
Steps done|पूर्ण पायऱ्या|पूरे चरण
Still with them in the asset register|साहित्य नोंदीनुसार अजून त्यांच्याकडे|सामान रजिस्टर के अनुसार अभी उनके पास
Back to the list|यादीकडे परत|सूची पर वापस
All exits|सर्व निर्गमने|सभी निकास
Last saved|शेवटचे जतन|आख़िरी बार सहेजा
Next:|पुढे:|आगे:
Let the employee answer|कर्मचाऱ्याला उत्तर देऊ द्या|कर्मचारी को उत्तर देने दें
Copy link|लिंक कॉपी करा|लिंक कॉपी करें
Add note|टीप जोडा|टिप्पणी जोड़ें
Earnings less deductions|कमाई वजा कपात|आय घटा कटौती
`;

export const REST_ENTRIES = PART_1.trim().split("\n").map((l) => l.split("|") as [string, string, string]);
