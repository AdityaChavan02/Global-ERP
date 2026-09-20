const fs = require('fs');
const file = 'c:/Users/tatha/ASTA/Global-ERP/Frontend/src/app/components/VendorManagementDashboard.tsx';
let content = fs.readFileSync(file, 'utf8');

if (!content.includes('MasterVendorsTable')) {
  content = content.replace('import { getOnboardingVendors', 'import MasterVendorsTable, { MasterVendor } from \'./MasterVendorsTable\';\nimport { getOnboardingVendors');
}

content = content.replace(/await fetchMasterVendors\(\);/g, 'setRefreshMasterCounter(prev => prev + 1);');

const startIdx = content.indexOf('{/* ══════════════ VENDOR MASTER DATA ══════════════ */}');
const endIdxStr = '          </div>\n        )}\n\n      </div>\n\n      {/* ══ Pending Review Slide-Over ══ */}';
const endIdx = content.indexOf(endIdxStr);

if (startIdx > -1 && endIdx > -1) {
  const newTable = `{/* ══════════════ VENDOR MASTER DATA ══════════════ */}
        {activeTab === "masterdata" && (
          <MasterVendorsTable 
            refreshCounter={refreshMasterCounter}
            renderActions={(vendor) => (
              <div className="flex items-center justify-end gap-1.5">
                <button onClick={() => openMasterVendorView(vendor)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded transition-colors" title="View"><Eye className="w-4 h-4" /></button>
                <button onClick={() => { setSelectedMasterVendor(vendor); setShowBlacklistMasterModal(true); }} className="p-1.5 text-red-600 hover:bg-red-50 rounded transition-colors" title="Blacklist Vendor"><Shield className="w-4 h-4" /></button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button className="p-1.5 text-gray-500 hover:bg-gray-100 rounded transition-colors" title="More Actions">
                      <MoreVertical className="w-4 h-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        import("../utils/vendorPdfGenerator").then(({ printVendorRegistrationForm }) => {
                          const vendorData = {
                            vendorId: vendor.vendorId,
                            vendorName: vendor.vendorName,
                            email: vendor.contactEmail,
                            companyName: vendor.fullData?.companyProfile?.legalName || vendor.vendorName,
                            contactPerson: vendor.contactPerson,
                            phone: vendor.contactPhone,
                            approvedAt: vendor.fullData?.approvedAt || new Date().toISOString(),
                            registrationData: vendor.fullData || {}
                          };
                          printVendorRegistrationForm(vendorData);
                        }).catch(err => {
                          console.error(err);
                          alert("Failed to load PDF generator.");
                        });
                      }}
                      className="cursor-pointer flex items-center gap-2 text-xs"
                    >
                      <Download className="w-3.5 h-3.5 text-emerald-600" /> Download PDF
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(\`Are you sure you want to resend the VRF to \${vendor.vendorName} for detail updates?\`)) {
                          handleResendUpdate(vendor);
                        }
                      }}
                      className="cursor-pointer flex items-center gap-2 text-xs border-t border-gray-100 mt-1 pt-1"
                    >
                      <Mail className="w-3.5 h-3.5 text-blue-600" /> Resend Update Form
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}
          />
        )}

      </div>

      {/* ══ Pending Review Slide-Over ══ */}`;
  content = content.substring(0, startIdx) + newTable + content.substring(endIdx + endIdxStr.length);
}

fs.writeFileSync(file, content);
console.log('Refactored MasterVendor table in VendorManagementDashboard.tsx');
