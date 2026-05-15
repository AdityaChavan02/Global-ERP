import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router';
import {
  LogOut,
  User,
  ChevronDown,
  Plus,
  Search,
  PenSquare,
  ArrowUp,
  Paperclip,
  X,
  Menu,
  Settings,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import * as Dialog from '@radix-ui/react-dialog';
import * as Switch from '@radix-ui/react-switch';
import logo from '../../imports/image-1.png';

// ─── Types ───────────────────────────────────────────────────────────────────

interface TableData {
  headers: string[];
  rows: string[][];
}

interface Message {
  id: number;
  text: string;
  sender: 'user' | 'bot';
  timestamp: Date;
  tableData?: TableData;
}

interface ChatHistory {
  id: number;
  title: string;
  messages: Message[];
  timestamp: Date;
}

interface ExamplePrompt {
  label: string;
  prompt: string;
}

// ─── Departments ─────────────────────────────────────────────────────────────

const departments = [
  'Architecture',
  'Structural',
  'Mechanical',
  'Electrical',
  'Plumbing',
  'HR',
  'Finance',
  'Accounting',
  'Procurement',
  'Export',
  'PMC',
  'Construction',
  'Artificial Intelligence',
];

// ─── Department-specific example prompts ─────────────────────────────────────

const departmentPrompts: Record<string, ExamplePrompt[]> = {
  HR: [
    { label: 'Team Structure', prompt: 'Show me the HR team structure and roles' },
    { label: 'Headcount by Level', prompt: 'Show headcount breakdown by seniority level' },
    { label: 'Recruitment Pipeline', prompt: 'List current open positions and candidates' },
    { label: 'Attendance Summary', prompt: 'Show monthly attendance summary' },
  ],
  Architecture: [
    { label: 'Draft Team', prompt: 'Show me the Architecture draft team members and specializations' },
    { label: 'Project Assignments', prompt: 'List current project assignments per architect' },
    { label: 'Drawing Review Status', prompt: 'Show drawing review and approval status' },
    { label: 'Software Tools', prompt: 'What software tools does the team use?' },
  ],
  Structural: [
    { label: 'Team Roles', prompt: 'Show structural engineering team roles and responsibilities' },
    { label: 'Active Projects', prompt: 'List active structural projects and leads' },
    { label: 'Material Schedule', prompt: 'Show structural material schedule' },
    { label: 'Load Calculations', prompt: 'Summarize load calculation assignments' },
  ],
  Mechanical: [
    { label: 'MEP Team', prompt: 'Show the MEP team breakdown by discipline' },
    { label: 'System Specifications', prompt: 'List MEP system specifications by project' },
    { label: 'Inspection Checklist', prompt: 'Show MEP site inspection checklist' },
    { label: 'Equipment Schedule', prompt: 'Show MEP equipment schedule' },
  ],
  Electrical: [
    { label: 'MEP Team', prompt: 'Show the MEP team breakdown by discipline' },
    { label: 'System Specifications', prompt: 'List MEP system specifications by project' },
    { label: 'Inspection Checklist', prompt: 'Show MEP site inspection checklist' },
    { label: 'Equipment Schedule', prompt: 'Show MEP equipment schedule' },
  ],
  Plumbing: [
    { label: 'MEP Team', prompt: 'Show the MEP team breakdown by discipline' },
    { label: 'System Specifications', prompt: 'List MEP system specifications by project' },
    { label: 'Inspection Checklist', prompt: 'Show MEP site inspection checklist' },
    { label: 'Equipment Schedule', prompt: 'Show MEP equipment schedule' },
  ],
  Finance: [
    { label: 'Budget Summary', prompt: 'Show departmental budget summary' },
    { label: 'Expenses by Category', prompt: 'List monthly expenses by category' },
    { label: 'Cash Flow', prompt: 'Show quarterly cash flow overview' },
    { label: 'Invoice Status', prompt: 'List outstanding invoices and due dates' },
  ],
  Accounting: [
    { label: 'Ledger Summary', prompt: 'Show general ledger summary by account' },
    { label: 'Payroll Breakdown', prompt: 'Show payroll breakdown by department' },
    { label: 'Tax Obligations', prompt: 'List upcoming tax deadlines and amounts' },
    { label: 'Reconciliation Status', prompt: 'Show account reconciliation status' },
  ],
  Procurement: [
    { label: 'Vendor List', prompt: 'Show approved vendor list with ratings' },
    { label: 'Purchase Orders', prompt: 'List open purchase orders and delivery status' },
    { label: 'RFQ Status', prompt: 'Show request for quotation status' },
    { label: 'Savings Report', prompt: 'Show procurement savings by category' },
  ],
  Export: [
    { label: 'Shipment Status', prompt: 'Show active shipments and delivery status' },
    { label: 'Customs Documents', prompt: 'List required customs documents by destination' },
    { label: 'Export Clients', prompt: 'Show export clients by region and volume' },
    { label: 'Compliance Checklist', prompt: 'Show export compliance checklist' },
  ],
  PMC: [
    { label: 'Project Management', prompt: 'Show project management team and roles' },
    { label: 'Project Status', prompt: 'List current project statuses and timelines' },
    { label: 'Risk Management', prompt: 'Show risk management plan and key risks' },
    { label: 'Quality Control', prompt: 'Show quality control procedures and standards' },
  ],
  Construction: [
    { label: 'Site Management', prompt: 'Show site management team and roles' },
    { label: 'Construction Schedule', prompt: 'List construction schedule and milestones' },
    { label: 'Material Tracking', prompt: 'Show material tracking and inventory' },
    { label: 'Safety Compliance', prompt: 'Show safety compliance and incident reports' },
  ],
  'Artificial Intelligence': [
    { label: 'AI Team', prompt: 'Show AI team members and specializations' },
    { label: 'AI Projects', prompt: 'List current AI projects and leads' },
    { label: 'Data Management', prompt: 'Show data management and storage' },
    { label: 'Model Training', prompt: 'Show AI model training and performance' },
  ],
};

// ─── Hardcoded bot responses with table data ─────────────────────────────────

const predefinedResponses: Record<
  string,
  { intro: string; tableData: TableData }
> = {
  'Show me the HR team structure and roles': {
    intro:
      'Here is the current HR department team structure including all members, their roles, levels, and primary responsibilities:',
    tableData: {
      headers: ['Name', 'Role', 'Level', 'Responsibilities', 'Email'],
      rows: [
        ['Sarah Johnson', 'HR Manager', 'Senior', 'Recruitment, Policy, Compliance', 's.johnson@company.com'],
        ['Ahmed Al-Rashid', 'HR Business Partner', 'Mid', 'Employee Relations, Strategy', 'a.rashid@company.com'],
        ['Maria Santos', 'Talent Acquisition Lead', 'Mid', 'Sourcing, Interviews, Offers', 'm.santos@company.com'],
        ['David Chen', 'HR Coordinator', 'Junior', 'Onboarding, Document Control', 'd.chen@company.com'],
        ['Fatima Al-Zahra', 'Payroll Specialist', 'Mid', 'Payroll Processing, Benefits', 'f.alzahra@company.com'],
        ['Lina Hassan', 'Training & Dev. Officer', 'Junior', 'L&D Programs, Inductions', 'l.hassan@company.com'],
      ],
    },
  },

  'Show headcount breakdown by seniority level': {
    intro: 'Below is the headcount breakdown across all departments by seniority level as of the current reporting period:',
    tableData: {
      headers: ['Department', 'Senior', 'Mid-Level', 'Junior', 'Intern', 'Total'],
      rows: [
        ['Architecture', '4', '6', '5', '2', '17'],
        ['Structural', '3', '5', '4', '1', '13'],
        ['Mechanical', '2', '4', '6', '2', '14'],
        ['Electrical', '2', '4', '6', '2', '14'],
        ['Plumbing', '2', '4', '6', '2', '14'],
        ['HR', '1', '3', '2', '0', '6'],
        ['Finance', '2', '3', '2', '1', '8'],
        ['Accounting', '1', '2', '3', '0', '6'],
        ['Procurement', '2', '3', '2', '1', '8'],
        ['Export', '1', '2', '2', '0', '5'],
        ['PMC', '2', '3', '2', '1', '8'],
        ['Construction', '2', '3', '2', '1', '8'],
        ['Artificial Intelligence', '2', '3', '2', '1', '8'],
        ['Total', '16', '28', '26', '7', '77'],
      ],
    },
  },

  'List current open positions and candidates': {
    intro: 'Here are the currently open positions along with the number of candidates in the pipeline:',
    tableData: {
      headers: ['Position', 'Department', 'Level', 'Candidates', 'Status', 'Target Start'],
      rows: [
        ['Senior Architect', 'Architecture', 'Senior', '8', 'Final Interview', 'Jun 2026'],
        ['BIM Coordinator', 'Architecture', 'Mid', '5', 'Technical Test', 'Jul 2026'],
        ['Structural Engineer', 'Structural', 'Mid', '12', 'Screening', 'Jun 2026'],
        ['MEP Designer', 'Mechanical', 'Junior', '9', 'HR Interview', 'May 2026'],
        ['Procurement Officer', 'Procurement', 'Junior', '6', 'Offer Stage', 'May 2026'],
      ],
    },
  },

  'Show monthly attendance summary': {
    intro: 'Monthly attendance summary for April 2026 across departments:',
    tableData: {
      headers: ['Department', 'Working Days', 'Avg Attendance %', 'Late Arrivals', 'Absences', 'Remote Days'],
      rows: [
        ['Architecture', '22', '96%', '3', '2', '44'],
        ['Structural', '22', '94%', '5', '3', '26'],
        ['Mechanical', '22', '97%', '2', '1', '28'],
        ['HR', '22', '99%', '1', '0', '12'],
        ['Finance', '22', '98%', '2', '1', '16'],
        ['Accounting', '22', '95%', '4', '2', '12'],
        ['Procurement', '22', '96%', '3', '2', '16'],
        ['Export', '22', '93%', '6', '3', '10'],
      ],
    },
  },

  'Show me the Architecture draft team members and specializations': {
    intro:
      'Here is the complete Architecture draft team — members, their specializations, tools, and experience levels:',
    tableData: {
      headers: ['Name', 'Role', 'Specialization', 'Software Tools', 'Experience'],
      rows: [
        ['Kiara', 'Lead Architect', 'Concept & Structural Design', 'AutoCAD, Revit, SketchUp', '12 yrs'],
        ['Mohini Desai', 'Senior Drafter', 'Technical & Construction Drawings', 'AutoCAD, Revit', '8 yrs'],
        ['Mohini Desai', 'Architect', 'Façade & Envelope Design', 'Revit, Rhino, Grasshopper', '6 yrs'],
        ['Jyoti ', 'BIM Coordinator', '3D Modeling & Coordination', 'Revit, Navisworks', '7 yrs'],
        ['Joyti', 'Junior Drafter', '2D Layouts & Shop Drawings', 'AutoCAD, SolidWorks', '3 yrs'],
        ['Mohini Desai', 'Interior Drafter', 'Interior Layouts & FF&E', 'AutoCAD, 3ds Max', '4 yrs'],
        ['Mohini Desai', 'Visualization Artist', 'Renders & Presentations', 'Lumion, D5 Render, Photoshop', '5 yrs'],
      ],
    },
  },


  'Show drawing review and approval status': {
    intro: 'Below is the current drawing review and approval status across active architecture packages:',
    tableData: {
      headers: ['Drawing Package', 'Prepared By', 'Submitted', 'Reviewer', 'Status', 'Comments'],
      rows: [
        ['Floor Plans – Level 1-5', 'Nour Hassan', '28 Apr 2026', 'Khalid Ibrahim', '✅ Approved', 'Issued for Construction'],
        ['Façade Elevations', 'James Park', '02 May 2026', 'Khalid Ibrahim', '🔄 Under Review', 'Pending glazing spec'],
        ['Staircase Details', 'Carlos Rivera', '01 May 2026', 'Nour Hassan', '⚠️ Revise', 'Handrail dimensions incorrect'],
        ['Interior Layouts', 'Sara Al-Ali', '30 Apr 2026', 'Khalid Ibrahim', '✅ Approved', 'Issued for Tender'],
        ['Roof Plan', 'Layla Mahmoud', '03 May 2026', 'Khalid Ibrahim', '🔄 Under Review', 'Awaiting MEP coordination'],
        ['Site Plan', 'Carlos Rivera', '25 Apr 2026', 'Nour Hassan', '✅ Approved', 'As-built submitted'],
      ],
    },
  },

  'What software tools does the team use?': {
    intro: 'Here is a breakdown of the software tools used across the Architecture team by category:',
    tableData: {
      headers: ['Category', 'Software', 'Used By', 'License Type', 'Proficiency'],
      rows: [
        ['CAD Drafting', 'AutoCAD 2025', 'All drafters', 'Enterprise', 'Advanced'],
        ['BIM Authoring', 'Autodesk Revit 2025', 'BIM Coord, Architects', 'Enterprise', 'Advanced'],
        ['3D Modeling', 'Rhinoceros 3D + Grasshopper', 'Jyoti', 'Individual', 'Advanced'],
        ['3D Modeling', 'SketchUp Pro', 'Jyoti', 'Individual', 'Intermediate'],
        ['BIM Coordination', 'Autodesk Navisworks', 'Jyoti', 'Enterprise', 'Advanced'],
        ['Rendering', 'Lumion 12', 'Mohini Desai', 'Enterprise', 'Expert'],
        ['Rendering', 'D5 Render', 'Mohini Desai', 'Individual', 'Advanced'],
        ['Post-Production', 'Adobe Photoshop', 'Mohini Deasai', 'Team', 'Expert'],
        ['PM / Coordination', 'Autodesk Docs', 'All members', 'Enterprise', 'Intermediate'],
      ],
    },
  },

  'Show AI team members and specializations': {
    intro: 'Here is the current Artificial Intelligence vertical team at Company:',
    tableData: {
      headers: ['Name', 'Role', 'Level', 'Specialization', 'Email'],
      rows: [
        ['Aditya Chavan', 'AI Engineer', 'Lead', 'AI / ML Development', 'contributor@company.ai'],
        ['contributor Kumar', 'AI Intern', 'Intern', 'AI / ML Development', 'contributor@company.ai'],
        ['Siddharth Jana', 'AI Intern', 'Intern', 'AI / ML Development', 'sidhart.j@company.ai'],
        ['contributor Raj', 'AI Intern', 'Intern', 'AI / ML Development', 'contributor@company.ai'],

      ],
    },
  },
};

// ─── Generic fallback tables by department ───────────────────────────────────

const genericFallback: Record<string, { intro: string; tableData: TableData }> = {
  Architecture: {
    intro: 'Here is a general summary related to your Architecture query:',
    tableData: {
      headers: ['Item', 'Details'],
      rows: [
        ['Department', 'Architecture'],
        ['Team Size', '17 members'],
        ['Active Projects', '6 projects'],

      ],
    },
  },
  HR: {
    intro: 'Here is a general summary related to your HR query:',
    tableData: {
      headers: ['Item', 'Details'],
      rows: [
        ['Department', 'Human Resources'],
        ['Team Size', '6 members'],
        ['Open Positions', '5 roles'],
        ['Pending Onboarding', '2 new hires'],
      ],
    },
  },
};

// ─── Component ───────────────────────────────────────────────────────────────

export default function Chat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [selectedDept, setSelectedDept] = useState('Architecture');
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatHistory[]>([]);
  const [currentChatId, setCurrentChatId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [deptDropdownOpen, setDeptDropdownOpen] = useState(false);
  const [personalizationOpen, setPersonalizationOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = Math.min(ta.scrollHeight, 200) + 'px';
    }
  }, [inputValue]);

  const getBotResponse = (userText: string): { text: string; tableData?: TableData } => {
    const trimmed = userText.trim();
    if (predefinedResponses[trimmed]) {
      const r = predefinedResponses[trimmed];
      return { text: r.intro, tableData: r.tableData };
    }
    const fallback = genericFallback[selectedDept];
    if (fallback) {
      return { text: fallback.intro, tableData: fallback.tableData };
    }
    return {
      text: `Thank you for your message. I'm the ${selectedDept} AI assistant. This is a demo response — your actual AI-powered answers will appear here.`,
    };
  };

  const handleSendMessage = (e: React.FormEvent, overrideText?: string) => {
    e.preventDefault();
    const textToSend = overrideText ?? inputValue;
    if (!textToSend.trim() && attachedFiles.length === 0) return;

    let messageText = textToSend;
    if (attachedFiles.length > 0) {
      const fileNames = attachedFiles.map((f) => f.name).join(', ');
      messageText += `\n\n[Attached files: ${fileNames}]`;
    }

    const userMessage: Message = {
      id: Date.now(),
      text: messageText,
      sender: 'user',
      timestamp: new Date(),
    };

    const updatedMessages = [...messages, userMessage];
    setMessages(updatedMessages);
    setInputValue('');
    setAttachedFiles([]);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    setTimeout(() => {
      const response = getBotResponse(textToSend);
      const botMessage: Message = {
        id: Date.now() + 1,
        text: response.text,
        sender: 'bot',
        timestamp: new Date(),
        tableData: response.tableData,
      };

      setMessages((prev) => {
        const newMessages = [...prev, botMessage];
        if (currentChatId === null && prev.length === 1) {
          const newChat: ChatHistory = {
            id: Date.now(),
            title: prev[0]?.text.substring(0, 40) + (prev[0]?.text.length > 40 ? '...' : ''),
            messages: newMessages,
            timestamp: new Date(),
          };
          setChatHistory((h) => [newChat, ...h]);
          setCurrentChatId(newChat.id);
        } else if (currentChatId !== null) {
          setChatHistory((h) =>
            h.map((c) => (c.id === currentChatId ? { ...c, messages: newMessages } : c))
          );
        }
        return newMessages;
      });
    }, 800);
  };

  const handleExampleClick = (prompt: string) => {
    const fakeEvent = { preventDefault: () => { } } as React.FormEvent;
    handleSendMessage(fakeEvent, prompt);
  };

  const handleLogout = () => navigate('/');

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setAttachedFiles([...attachedFiles, ...Array.from(e.target.files)]);
  };

  const removeFile = (index: number) => {
    setAttachedFiles(attachedFiles.filter((_, i) => i !== index));
  };

  const todayChats = chatHistory.filter(
    (c) => c.timestamp.toDateString() === new Date().toDateString()
  );
  const olderChats = chatHistory.filter(
    (c) => c.timestamp.toDateString() !== new Date().toDateString()
  );

  const handleNewChat = () => {
    if (messages.length > 0 && currentChatId === null) {
      const newChat: ChatHistory = {
        id: Date.now(),
        title: messages[0]?.text.substring(0, 30) + '...' || 'New Chat',
        messages,
        timestamp: new Date(),
      };
      setChatHistory([newChat, ...chatHistory]);
    }
    setMessages([]);
    setCurrentChatId(null);
  };

  const handleSelectChat = (chatId: number) => {
    const found = chatHistory.find((c) => c.id === chatId);
    if (found) {
      setMessages(found.messages);
      setCurrentChatId(chatId);
    }
  };

  const currentPrompts = departmentPrompts[selectedDept] ?? departmentPrompts['Architecture'];

  // ─── Render ─────────────────────────────────────────────────────────────────

  return (
    <div
      className="size-full flex overflow-hidden bg-white"
      style={{ fontFamily: 'Montserrat, sans-serif' }}
    >
      {/* ════════════ SIDEBAR ════════════ */}
      <aside
        className={`${sidebarOpen ? 'w-64' : 'w-0'
          } flex-shrink-0 bg-[#f9f9f9] border-r border-gray-200 transition-all duration-300 overflow-hidden flex flex-col`}
      >
        {/* Top row */}
        <div className="flex items-center justify-between px-3 pt-4 pb-2">
          <div
            className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
            style={{ background: 'linear-gradient(135deg, #010073, #0dc74b)' }}
          >
            <span
              className="text-white text-xs"
              style={{ fontFamily: 'Squada One, sans-serif' }}
            >
              A
            </span>
          </div>
          <button
            onClick={handleNewChat}
            title="New chat"
            className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-200 rounded-lg transition-colors"
          >
            <PenSquare className="w-[18px] h-[18px]" />
          </button>
        </div>

        {/* Search */}
        <div className="px-2 pb-2">
          <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-500 hover:bg-gray-200 rounded-lg transition-colors">
            <Search className="w-4 h-4" />
            <span>Search chats</span>
          </button>
        </div>

        {/* History */}
        <div className="flex-1 overflow-y-auto px-2 space-y-4">
          {todayChats.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 px-3 py-1 mt-2">Today</p>
              {todayChats.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => handleSelectChat(chat.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg hover:bg-gray-200 transition-colors ${currentChatId === chat.id ? 'bg-gray-200' : ''
                    }`}
                >
                  <p className="text-sm text-gray-700 truncate">{chat.title}</p>
                </button>
              ))}
            </div>
          )}
          {olderChats.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 px-3 py-1 mt-2">Previous 7 Days</p>
              {olderChats.map((chat) => (
                <button
                  key={chat.id}
                  onClick={() => handleSelectChat(chat.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg hover:bg-gray-200 transition-colors ${currentChatId === chat.id ? 'bg-gray-200' : ''
                    }`}
                >
                  <p className="text-sm text-gray-700 truncate">{chat.title}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* User */}
        <div className="p-2 border-t border-gray-200 mt-auto">
          <Dialog.Root open={personalizationOpen} onOpenChange={setPersonalizationOpen}>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="w-full flex items-center justify-between px-3 py-2 hover:bg-gray-200 rounded-lg transition-colors outline-none">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white font-medium text-xs"
                      style={{ backgroundColor: '#7a8ba3' }}
                    >
                      SK
                    </div>
                    <span className="text-sm text-gray-700 font-medium truncate">contributor Kumar</span>
                  </div>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="start"
                  side="top"
                  className="z-50 w-64 bg-white rounded-xl shadow-[0_4px_24px_rgba(0,0,0,0.1)] border border-gray-100 p-2 text-sm font-medium text-gray-700"
                  sideOffset={8}
                >
                  <DropdownMenu.Item className="px-3 py-2 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center justify-between text-gray-900 group">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white font-medium text-xs" style={{ backgroundColor: '#7a8ba3' }}>
                        SK
                      </div>
                      <div className="flex flex-col">
                        <span className="font-medium">contributor Kumar</span>
                        <span className="text-xs text-gray-400 font-normal mt-0.5">Go</span>
                      </div>
                    </div>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="h-px bg-gray-100 my-1.5 mx-2" />
                  <Dialog.Trigger asChild>
                    <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                      <Sparkles className="w-4 h-4 text-gray-600" />
                      <span>Personalization</span>
                    </DropdownMenu.Item>
                  </Dialog.Trigger>
                  <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                    <User className="w-4 h-4 text-gray-600" />
                    <span>Profile</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                    <Settings className="w-4 h-4 text-gray-600" />
                    <span>Settings</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="h-px bg-gray-100 my-1.5 mx-2" />
                  <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3 flex-1 justify-between">
                    <div className="flex items-center gap-3">
                      <HelpCircle className="w-4 h-4 text-gray-600" />
                      <span>Help</span>
                    </div>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item
                    onSelect={handleLogout}
                    className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3 text-gray-700"
                  >
                    <LogOut className="w-4 h-4 text-gray-600" />
                    <span>Log out</span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 bg-black/40 z-[100]" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-xl z-[101] flex flex-col focus:outline-none" style={{ fontFamily: 'sans-serif' }}>
                <div className="px-6 py-5 flex items-center justify-between sticky top-0 bg-white rounded-t-2xl z-10">
                  <Dialog.Title className="text-xl font-semibold text-gray-900">Personalization</Dialog.Title>
                  <Dialog.Close className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors">
                    <X className="w-5 h-5" />
                  </Dialog.Close>
                </div>

                <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-8 text-[15px]">
                  {/* Style and Tone section */}
                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1 max-w-[80%]">
                        <label className="font-medium text-gray-900">Base style and tone</label>
                        <p className="text-sm text-gray-500">Set the style and tone of how ChatGPT responds to you. This doesn't impact ChatGPT's capabilities.</p>
                      </div>
                      <button className="flex items-center gap-1 text-gray-900 hover:bg-gray-50 px-2 py-1 rounded">
                        <span>Default</span>
                        <ChevronDown className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="pt-2">
                      <h4 className="font-medium text-gray-900 mb-1">Characteristics</h4>
                      <p className="text-sm text-gray-500 mb-4">Choose additional customizations on top of your base style and tone.</p>

                      <div className="space-y-4">
                        {[
                          'Warm',
                          'Enthusiastic',
                          'Headers & Lists',
                          'Emoji'
                        ].map((item) => (
                          <div key={item} className="flex items-center justify-between">
                            <span className="text-gray-900">{item}</span>
                            <button className="flex items-center gap-1 text-gray-900 hover:bg-gray-50 px-2 py-1 rounded">
                              <span>Default</span>
                              <ChevronDown className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Fast Answers */}
                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1 max-w-[80%]">
                        <label className="font-medium text-gray-900">Fast answers</label>
                        <p className="text-sm text-gray-500">ChatGPT can sometimes use its general knowledge to give fast, in-depth answers. These aren't personalized and don't use your memory.</p>
                      </div>
                      <Switch.Root defaultChecked className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-blue-600 outline-none cursor-pointer">
                        <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                      </Switch.Root>
                    </div>

                    <div className="space-y-2 pt-2">
                      <label className="font-medium text-gray-900">Custom instructions</label>
                      <textarea
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300 resize-none min-h-[60px]"
                        placeholder="Additional behavior, style, and tone preferences"
                      />
                    </div>
                  </div>

                  {/* About You */}
                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <h3 className="text-lg font-medium text-gray-900">About you</h3>

                    <div className="space-y-2">
                      <label className="text-gray-900">Nickname</label>
                      <input
                        type="text"
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300"
                        placeholder="What should ChatGPT call you?"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-gray-900">Occupation</label>
                      <input
                        type="text"
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300"
                        placeholder="Home daycare manager"
                      />
                    </div>

                    <div className="space-y-2">
                      <label className="text-gray-900">More about you</label>
                      <textarea
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300 resize-none min-h-[60px]"
                        placeholder="Interests, values, or preferences to keep in mind"
                      />
                    </div>
                  </div>

                  {/* Memory */}
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-medium text-gray-900">Memory</h3>
                        <div className="w-4 h-4 rounded-full border border-gray-400 flex items-center justify-center text-gray-400 text-xs font-serif">?</div>
                      </div>
                      <button className="px-4 py-1.5 rounded-full border border-gray-200 text-sm font-medium hover:bg-gray-50">
                        Manage
                      </button>
                    </div>

                    <div className="space-y-6 border-b border-gray-100 pb-6">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 max-w-[80%]">
                          <label className="text-gray-900">Reference saved memories</label>
                          <p className="text-sm text-gray-500">Let ChatGPT save and use memories when responding.</p>
                        </div>
                        <Switch.Root defaultChecked className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-blue-600 outline-none cursor-pointer">
                          <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                        </Switch.Root>
                      </div>

                      <div className="flex items-start justify-between">
                        <div className="space-y-1 max-w-[80%]">
                          <label className="text-gray-900">Reference chat history</label>
                          <p className="text-sm text-gray-500">Let ChatGPT reference all previous conversations when responding.</p>
                        </div>
                        <Switch.Root defaultChecked className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-blue-600 outline-none cursor-pointer">
                          <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                        </Switch.Root>
                      </div>
                    </div>

                    <p className="text-sm text-gray-500">
                      ChatGPT may use Memory to personalize queries to search providers, such as Bing. <a href="#" className="underline hover:text-gray-700">Learn more</a>
                    </p>
                  </div>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </aside>

      {/* ════════════ MAIN PANEL ════════════ */}
      <div className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Header */}
        <header className="flex items-center justify-between px-4 py-3 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Company logo beside department selector */}
            <img src={logo} alt="Company Logo" className="h-9 w-auto" />

            {/* Department selector */}
            <div className="relative">
              <button
                onClick={() => setDeptDropdownOpen(!deptDropdownOpen)}
                className="flex items-center gap-1.5 px-3 py-1.5 hover:bg-gray-100 rounded-xl transition-colors"
              >
                <span
                  className="text-gray-900"
                  style={{ fontFamily: 'Squada One, sans-serif', fontSize: '1.1rem' }}
                >
                  {selectedDept}
                </span>
                <ChevronDown
                  className={`w-4 h-4 text-gray-500 transition-transform ${deptDropdownOpen ? 'rotate-180' : ''
                    }`}
                />
              </button>

              {deptDropdownOpen && (
                <div className="absolute top-full left-0 mt-1 w-52 bg-white border border-gray-200 rounded-xl shadow-lg z-50 py-1 overflow-y-auto" style={{ maxHeight: '260px' }}>
                  {departments.map((dept) => (
                    <button
                      key={dept}
                      onClick={() => {
                        setSelectedDept(dept);
                        setDeptDropdownOpen(false);
                      }}
                      className={`w-full text-left px-4 py-2.5 text-sm transition-colors hover:bg-gray-50 flex items-center justify-between ${selectedDept === dept ? 'text-[#010073] font-semibold' : 'text-gray-700'
                        }`}
                    >
                      {dept}
                      {selectedDept === dept && (
                        <span className="w-2 h-2 rounded-full bg-[#0dc74b] flex-shrink-0" />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-2 px-3 py-2 text-sm text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </header>

        {/* Messages / Welcome */}
        <div
          className="flex-1 overflow-y-auto"
          onClick={() => setDeptDropdownOpen(false)}
        >
          {messages.length === 0 ? (
            /* ── Welcome ── */
            <div className="h-full flex flex-col items-center justify-center px-6 py-12">
              <img src={logo} alt="Company Logo" className="h-20 w-auto mb-4" />

              {/* globalerp by company.ai tagline */}
              <div className="flex flex-col items-center mb-8">
                <span
                  style={{
                    fontFamily: 'Squada One, sans-serif',
                    color: '#010073',
                    fontSize: '1.6rem',
                    letterSpacing: '0.05em',
                    lineHeight: 1,
                  }}
                >
                  globalerp
                </span>
                <span
                  style={{
                    fontFamily: 'Montserrat, sans-serif',
                    color: '#0dc74b',
                    fontSize: '0.7rem',
                    letterSpacing: '0.1em',
                    marginTop: '3px',
                  }}
                >
                  by company.ai
                </span>
              </div>

              <h1
                className="text-4xl text-center mb-3"
                style={{ fontFamily: 'Squada One, sans-serif', color: '#010073' }}
              >
                What's on your mind today?
              </h1>
              <p className="text-sm text-gray-400 mb-10">
                Select a suggestion or type your own question below.
              </p>

              {/* Department prompt chips */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-2xl">
                {currentPrompts.map((item, index) => (
                  <button
                    key={index}
                    onClick={() => handleExampleClick(item.prompt)}
                    className="p-4 bg-white border border-gray-200 rounded-2xl hover:border-[#010073]/30 hover:bg-[#010073]/[0.03] transition-all text-left group"
                  >
                    <p
                      className="text-xs mb-1 group-hover:text-[#010073] transition-colors"
                      style={{ color: '#0dc74b', fontFamily: 'Squada One, sans-serif' }}
                    >
                      {item.label}
                    </p>
                    <p className="text-sm text-gray-600">{item.prompt}</p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            /* ── Conversation ── */
            <div className="max-w-4xl mx-auto py-8 px-4 space-y-8">
              {messages.map((message) => (
                <div key={message.id}>
                  {message.sender === 'user' ? (
                    <div className="flex justify-end">
                      <div
                        className="max-w-[70%] rounded-2xl px-4 py-3 text-sm leading-relaxed text-white"
                        style={{ backgroundColor: '#010073' }}
                      >
                        <p className="whitespace-pre-wrap">{message.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      {/* Bot label */}
                      <p
                        className="text-sm"
                        style={{
                          fontFamily: 'Squada One, sans-serif',
                          color: '#010073',
                          letterSpacing: '0.02em',
                        }}
                      >
                        {selectedDept} AI
                      </p>

                      {/* Intro text */}
                      <p className="text-sm text-gray-800 leading-relaxed">{message.text}</p>

                      {/* Table */}
                      {message.tableData && (
                        <div className="w-full overflow-x-auto rounded-xl border border-gray-200 shadow-sm">
                          <table className="w-full text-sm border-collapse">
                            <thead>
                              <tr style={{ backgroundColor: '#010073' }}>
                                {message.tableData.headers.map((h, i) => (
                                  <th
                                    key={i}
                                    className="px-4 py-3 text-left text-white font-medium whitespace-nowrap"
                                    style={{ fontFamily: 'Montserrat, sans-serif' }}
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {message.tableData.rows.map((row, ri) => (
                                <tr
                                  key={ri}
                                  className="border-t border-gray-100 hover:bg-gray-50 transition-colors"
                                  style={{
                                    backgroundColor: ri % 2 === 0 ? '#fff' : '#f9fafb',
                                  }}
                                >
                                  {row.map((cell, ci) => (
                                    <td
                                      key={ci}
                                      className="px-4 py-3 text-gray-700 whitespace-nowrap"
                                    >
                                      {ci === 0 ? (
                                        <span className="font-medium text-gray-900">{cell}</span>
                                      ) : (
                                        cell
                                      )}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* ── ChatGPT-style Input ── */}
        <div className="px-4 pb-5 pt-2" onClick={() => setDeptDropdownOpen(false)}>
          <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto">
            {/* Attached files */}
            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2 px-1">
                {attachedFiles.map((file, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-1.5 bg-gray-100 border border-gray-200 rounded-lg px-3 py-1.5 text-xs text-gray-700"
                  >
                    <Paperclip className="w-3 h-3 text-gray-400" />
                    <span className="max-w-[120px] truncate">{file.name}</span>
                    <button
                      type="button"
                      onClick={() => removeFile(index)}
                      className="ml-1 text-gray-400 hover:text-gray-700 transition-colors"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Input box */}
            <div className="border border-gray-300 rounded-2xl bg-white shadow-sm focus-within:border-gray-400 transition-colors">
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSendMessage(e as unknown as React.FormEvent);
                  }
                }}
                placeholder="Ask anything..."
                rows={1}
                className="w-full px-4 pt-3.5 pb-1 resize-none outline-none bg-transparent text-sm text-gray-800 placeholder-gray-400 leading-relaxed"
                style={{
                  minHeight: '52px',
                  maxHeight: '200px',
                  fontFamily: 'Montserrat, sans-serif',
                }}
              />

              {/* Toolbar */}
              <div className="flex items-center justify-between px-3 pb-3 pt-1">
                <div className="flex items-center gap-1">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    onChange={handleFileSelect}
                    className="hidden"
                    accept="image/*,.pdf,.doc,.docx,.txt"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Attach files"
                    className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
                  >
                    <Plus className="w-5 h-5" />
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={!inputValue.trim() && attachedFiles.length === 0}
                  className="w-8 h-8 flex items-center justify-center rounded-full text-white transition-all disabled:opacity-25"
                  style={{
                    backgroundColor:
                      inputValue.trim() || attachedFiles.length > 0 ? '#010073' : '#9ca3af',
                  }}
                  title="Send"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-center text-xs text-gray-400 mt-2">
              Company AI can make mistakes. Please verify important information.
            </p>
          </form>
        </div>
      </div>
    </div>
  );
}