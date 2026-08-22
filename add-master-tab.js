const fs = require('fs');
const path = require('path');

const dashboards = [
  'PMGDashboard.tsx',
  'ArchitectureDashboard.tsx',
  'StructuralDashboard.tsx',
  'MechanicalDashboard.tsx',
  'ElectricalDashboard.tsx',
  'PlumbingDashboard.tsx'
];

dashboards.forEach(file => {
  const filePath = path.join(process.cwd(), 'Frontend', 'src', 'app', 'components', file);
  if (!fs.existsSync(filePath)) return;
  
  let content = fs.readFileSync(filePath, 'utf8');

  // Add import
  if (!content.includes('MasterDeliverablesList')) {
    content = content.replace(
      'import {',
      'import { MasterDeliverablesList } from "./ui/MasterDeliverablesList";\nimport {'
    );
  }

  // Add to tab list
  if (file === 'PMGDashboard.tsx') {
    if (!content.includes('id: "master-deliverables"')) {
      content = content.replace(
        '{ id: "overview", label: "Overview"',
        '{ id: "master-deliverables", label: "Master Deliverables", icon: ListTodo, badge: "Global" },\n              { id: "overview", label: "Overview"'
      );
      
      content = content.replace(
        'type WarRoomTab = "overview"',
        'type WarRoomTab = "master-deliverables" | "overview"'
      );
      
      content = content.replace(
        'useState<WarRoomTab>("overview")',
        'useState<WarRoomTab>("master-deliverables")'
      );
      
      content = content.replace(
        '{activeTab === "overview" && (',
        '{activeTab === "master-deliverables" && (\n              <MasterDeliverablesList />\n            )}\n\n            {activeTab === "overview" && ('
      );
    }
  } else {
    // For other dashboards
    if (!content.includes('Master Deliverables')) {
      // Add tab button
      content = content.replace(
        'onClick={() => setActiveTab("analytics")}',
        `onClick={() => setActiveTab("master-deliverables")}
            className={\`flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold transition-all border cursor-pointer \${
              activeTab === "master-deliverables"
                ? "bg-blue-50 text-[#010073] border-[#010073]/30"
                : "bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200"
            }\`}
          >
            <ListTodo className="w-4 h-4" />
            Master Deliverables
          </button>
          
          <button
            onClick={() => setActiveTab("analytics")}`
      );
      
      // Expand activeTab type
      content = content.replace(
        /useState<"analytics"/,
        'useState<"master-deliverables" | "analytics"'
      );
      
      // Default to master-deliverables
      content = content.replace(
        /useState<"master-deliverables" \| "analytics"([^>]+)>(\("analytics"\))/,
        'useState<"master-deliverables" | "analytics"$1>("master-deliverables")'
      );
      
      // Render content
      content = content.replace(
        '{activeTab === "analytics" && (',
        '{activeTab === "master-deliverables" && (\n          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 p-6">\n            <MasterDeliverablesList />\n          </div>\n        )}\n\n        {activeTab === "analytics" && ('
      );
    }
  }

  fs.writeFileSync(filePath, content);
  console.log('Updated ' + file);
});
