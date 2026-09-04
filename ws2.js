const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'hrms', 'OnboardingHrms.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// 1. Add candidateSearch state
content = content.replace(
  /const \[onboarding, setOnboarding\] = useState/,
  `const [candidateSearch, setCandidateSearch] = useState("");
  const [loginPromptData, setLoginPromptData] = useState<{ id: string; empNo: string } | null>(null);
  const [onboarding, setOnboarding] = useState`
);

// 2. Filter candidates based on search
content = content.replace(
  /const filteredCandidateRows = useMemo\(\(\) => candidateRows, \[candidateRows\]\);/,
  `const filteredCandidateRows = useMemo(() => {
    if (!candidateSearch) return candidateRows;
    const lower = candidateSearch.toLowerCase();
    return candidateRows.filter(r => 
      r.name.toLowerCase().includes(lower) || 
      (r.email && r.email.toLowerCase().includes(lower)) || 
      (r.department && r.department.toLowerCase().includes(lower))
    );
  }, [candidateRows, candidateSearch]);`
);

// 3. Remove system role global strip and add candidate search box
content = content.replace(
  /<div className="p-4 border-b border-border flex flex-wrap items-end gap-3">[\s\S]*?<\/div>\s*<div className="overflow-x-auto min-w-0">/,
  `<div className="p-4 border-b border-border">
            <Input 
              placeholder="Search candidates by name, email or department" 
              value={candidateSearch} 
              onChange={(e) => setCandidateSearch(e.target.value)} 
            />
            <div className="text-caption text-muted-foreground mt-2">{filteredCandidateRows.length} candidates</div>
          </div>
          <div className="overflow-x-auto min-w-0">`
);

// 4. Update saveSubmission
content = content.replace(
  /const saveSubmission = async \(storedForm: StoredOnboardingForm\) => \{[\s\S]*?try \{[\s\S]*?const empNo = storedForm\.employeeNumber \|\| \`EMP-\$\{Date\.now\(\)\}\`;[\s\S]*?await submitOnboardingFormToBackend\(activeSubmission\.id, storedForm\);[\s\S]*?const approveRes = await approveOnboardingForm[\s\S]*?if \(approveRes\.login\) \{[\s\S]*?\}[\s\S]*?await loadOnboardingData\(\);[\s\S]*?setReviewOpen\(false\);[\s\S]*?try \{[\s\S]*?const html = buildEmployeeFormHtml\(storedForm\);[\s\S]*?catch \(pdfErr\) \{[\s\S]*?\}[\s\S]*?\} catch \(e: any\) \{[\s\S]*?\}[\s\S]*?\};/,
  `const saveSubmission = async (storedForm: StoredOnboardingForm) => {
    if (!activeSubmission) return;
    try {
      const empNo = storedForm.employeeNumber || \`EMP-\${Date.now()}\`;
      await submitOnboardingFormToBackend(activeSubmission.id, storedForm);
      
      // Auto PDF generation
      try {
        const html = buildEmployeeFormHtml(storedForm);
        const pdfFile = await generatePdfFromHtml(html, 'onboarding-form.pdf');
        const { downloadURL } = await uploadFileToR2(pdfFile, 'pdfs');
        const emp = await getEmployeeByEmpNo(empNo);
        const docs = (emp as any).documents || {};
        await updateEmployee(empNo, { documents: { ...docs, onboardingPdfUrl: downloadURL } });
        notify.success('Onboarding PDF generated and saved.');
      } catch (pdfErr) {
        console.error('Auto PDF generation failed:', pdfErr);
      }
      
      await loadOnboardingData();
      const subId = activeSubmission.id;
      setReviewOpen(false);
      setLoginPromptData({ id: subId, empNo });
    } catch (e: any) {
      notify.error("Failed to save to master: " + e.message);
    }
  };
  
  const handleLoginCreation = async () => {
    if (!loginPromptData) return;
    try {
      const approveRes = await approveOnboardingForm(loginPromptData.id, loginPromptData.empNo, {
        systemRole: approveRole || undefined,
        loginEmail: approveLoginEmail.trim() || undefined,
      });
      if (approveRes.login) {
        setCreatedLogin(approveRes.login);
        notify.success(\`Login created for \${approveRes.login.email}.\`);
      }
      setApproveRole("");
      setApproveLoginEmail("");
      setLoginPromptData(null);
      await loadOnboardingData();
    } catch (e: any) {
      notify.error("Failed to create login: " + e.message);
    }
  };
  
  const skipLoginCreation = async () => {
    if (!loginPromptData) return;
    try {
      await approveOnboardingForm(loginPromptData.id, loginPromptData.empNo, {});
      setLoginPromptData(null);
      await loadOnboardingData();
    } catch (e: any) {
      notify.error("Failed to approve candidate: " + e.message);
    }
  };`
);

// 5. Add Dialog for Login Creation at the bottom
content = content.replace(
  /<\/PageContainer>/,
  `
      <Dialog open={!!loginPromptData} onOpenChange={(open) => !open && skipLoginCreation()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create an Global-ERP login for this person?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-1">
              <Label className="text-caption">System role (login)</Label>
              <Select value={approveRole || "none"} onValueChange={(v) => setApproveRole(v === "none" ? "" : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No login</SelectItem>
                  <SelectItem value="JUNIOR">Junior</SelectItem>
                  <SelectItem value="TEAM_LEADER">Team Leader</SelectItem>
                  <SelectItem value="SENIOR_MANAGER">Senior Manager</SelectItem>
                  <SelectItem value="MANAGEMENT">Management</SelectItem>
                  <SelectItem value="HR">HR</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label className="text-caption">Login email (optional)</Label>
              <Input type="email" value={approveLoginEmail} onChange={(e) => setApproveLoginEmail(e.target.value)} placeholder="Defaults to the onboarding email" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={skipLoginCreation}>Skip</Button>
            <Button onClick={handleLoginCreation}>Create login</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PageContainer>`
);

fs.writeFileSync(filePath, content, 'utf8');
console.log("Replacements done for WS2.");
