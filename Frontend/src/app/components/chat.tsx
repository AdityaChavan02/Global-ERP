import { useState, useRef, useEffect } from "react";
import { useNavigate, Link, useLocation } from "react-router";
import {
  LogOut,
  User,
  Plus,
  Search,
  PenSquare,
  ArrowUp,
  Paperclip,
  X,
  Menu,
  HelpCircle,
  Sparkles,
  Upload,
  Trash2,
  LayoutDashboard,
} from "lucide-react";
import ThemeToggle from "../../theme/ThemeToggle";
import { useTheme } from "../../theme/use-theme";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import * as Dialog from "@radix-ui/react-dialog";
import * as Switch from "@radix-ui/react-switch";
import logo from "../../imports/image-1.png";
import logoDark from "../../imports/Image-11.png";
import OnboardingFormModal from "./OnboardingFormModal";
import DiagramRenderer from "./DiagramRenderer";
import TableExportMenu from "./TableExportMenu";

import OfferLetterForm from "./OfferLetterForm";
import OfferLetterOutput from "./OfferLetterOutput";
import RelievingForm from "./RelievingForm";
import RelievingOutput from "./RelievingOutput";
import { getPersonalization, updatePersonalization } from "@/app/services/userApi";
import { createChatSession, getUserChatSessions, addMessage } from "@/app/services/chatApi";
import { queryEmployeeData, type EmployeeQueryResult } from "@/app/services/employeeQueryApi";

// ─── Types & Minimal Configs ─────────────────────────────────────────────────

export interface TableData {
  headers: string[];
  rows: string[][];
  rawRows?: unknown[][];
}

export interface ResumeCard {
  name: string;
  role: string;
  exp: string;
  status: "Shortlisted" | "Rejected" | "Under Review";
  dept: string;
  level?: string;
  initials?: string;
  skills?: string[];
}

export interface Message {
  id: number;
  text: string;
  sender: "user" | "bot";
  timestamp: Date;
  tableData?: TableData;
  diagramType?: "nbc-door-elevation" | "nbc-staircase-section" | "midc-setback-plan" | "nbc-room-layout" | "nbc-window-elevation" | "midc-industrial-layout";
  resumeCards?: ResumeCard[];
  showPortalLinks?: boolean;
  showExportDashboardButton?: boolean;
  employeeTable?: boolean;
}

export interface ChatHistory {
  id: number;
  title: string;
  messages: Message[];
  timestamp: Date;
}


// ─── Component ────────────────────────────────────────────────────────────────

export default function Chat() {
  const { theme } = useTheme();
  const isDark = theme === "dark" || (theme === "system" && typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [selectedDept, setSelectedDept] = useState("Department");
  const [chatSessionId, setChatSessionId] = useState<number | null>(null);
  const [attachedFiles, setAttachedFiles] = useState<File[]>([]);
  const [chatHistory, setChatHistory] = useState<ChatHistory[]>([]);
  const [currentChatId, setCurrentChatId] = useState<number | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [personalizationOpen, setPersonalizationOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [onboardingFormOpen, setOnboardingFormOpen] = useState(false);
  const [offerLetterFormOpen, setOfferLetterFormOpen] = useState(false);
  const [offerLetterData, setOfferLetterData] = useState<any | null>(null);
  const [relievingFormOpen, setRelievingFormOpen] = useState(false);
  const [relievingData, setRelievingData] = useState<any | null>(null);
  const [addPersonFormOpen, setAddPersonFormOpen] = useState(false);
  const [assetFormOpen, setAssetFormOpen] = useState(false);
  const [assetFormTab, setAssetFormTab] = useState<"Asset" | "IT Asset">("IT Asset");

  const initialItAssetData = { employeeId: "", employeeName: "", assets: [{ assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", description: "", software: { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } } }] };
  const initialGeneralAssetData = { vendorName: "", vendorPhone: "", vendorAddress: "", assets: [{ assetType: "", assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", maintenanceDate: "", description: "" }] };

  const [itAssetFormData, setItAssetFormData] = useState(initialItAssetData);
  const [generalAssetFormData, setGeneralAssetFormData] = useState(initialGeneralAssetData);
  const [genericUploadOpen, setGenericUploadOpen] = useState(false);
  const [genericUploadTitle, setGenericUploadTitle] = useState("");
  const [internalIssueFormOpen, setInternalIssueFormOpen] = useState(false);
  const [fileOptionsOpen, setFileOptionsOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState<{ id: number; employee_id: string; department_id: string; email: string; name: string } | null>(null);
  const [personalization, setPersonalization] = useState({
    baseStyle: "Default",
    characteristics: {
      warm: "Default",
      enthusiastic: "Default",
      headersAndLists: "Default",
      emoji: "Default"
    },
    fastAnswers: true,
    customInstructions: "",
    aboutMe: {
      nickname: "",
      occupation: "",
      moreAboutMe: ""
    },
    memory: {
      saveMemories: true,
      referenceHistory: true
    }
  });

  useEffect(() => {
    const storedPersonalization = localStorage.getItem('personalization');
    if (storedPersonalization) {
      try {
        setPersonalization(JSON.parse(storedPersonalization));
      } catch (err) {
        console.error('Error parsing personalization from localStorage:', err);
      }
    }
  }, []);

  useEffect(() => {
    const storedUser = localStorage.getItem('user');

    if (!storedUser) {
      navigate('/');
      return;
    }

    if (storedUser) {
      try {
        const user = JSON.parse(storedUser);
        setCurrentUser(user);


        if (user.department_id) {
          setSelectedDept(user.department_id);
        }

        // Fetch personalization from backend
        getPersonalization(user.id).then(data => {
          setPersonalization({
            baseStyle: data.base_style,
            characteristics: {
              warm: data.warm,
              enthusiastic: data.enthusiastic,
              headersAndLists: data.headers_and_lists,
              emoji: data.emoji
            },
            fastAnswers: data.fast_answers,
            customInstructions: data.custom_instructions,
            aboutMe: {
              nickname: data.nickname,
              occupation: data.occupation,
              moreAboutMe: data.more_about_me
            },
            memory: {
              saveMemories: data.save_memories,
              referenceHistory: data.reference_history
            }
          });
        }).catch(err => {
          console.error('Error fetching personalization:', err);
          // Fallback to localStorage if backend fails
          const storedPersonalization = localStorage.getItem('personalization');
          if (storedPersonalization) setPersonalization(JSON.parse(storedPersonalization));
        });
      } catch (err) {
        console.error('Error parsing user from localStorage:', err);
      }
    }
  }, []);

  // Load chat history from backend when user is set
  useEffect(() => {
    if (currentUser) {
      getUserChatSessions(currentUser.id)
        .then((sessions) => {
          // Convert backend ChatSession objects to ChatHistory objects
          const history: ChatHistory[] = sessions.map((session) => ({
            id: session.id,
            title: session.title || `Chat - ${new Date(session.created_at).toLocaleDateString()}`,
            messages: (session.messages || []).map((msg) => {
              const content = msg.content || {};
              return {
                id: msg.id,
                sender: msg.role === "user" ? "user" : "bot",
                timestamp: new Date(msg.created_at),
                text: typeof content.text === "string" ? content.text : "",
                tableData: content.tableData,
                diagramType: content.diagramType,
                resumeCards: content.resumeCards,
                showPortalLinks: content.showPortalLinks,
                showExportDashboardButton: content.showExportDashboardButton,
                employeeTable: content.employeeTable,
              };
            }),
            timestamp: new Date(session.created_at),
          }));
          setChatHistory(history);
        })
        .catch((err) => {
          console.error("Error loading chat history:", err);
        });
    }
  }, [currentUser]);

  const updatePersonalizationState = (newSettings: Partial<typeof personalization>) => {
    const updated = { ...personalization, ...newSettings };
    setPersonalization(updated);
    localStorage.setItem('personalization', JSON.stringify(updated));

    if (currentUser) {
      // Map to backend snake_case
      const backendData: any = {};
      if (newSettings.baseStyle) backendData.base_style = newSettings.baseStyle;
      if (newSettings.characteristics) {
        if (newSettings.characteristics.warm) backendData.warm = newSettings.characteristics.warm;
        if (newSettings.characteristics.enthusiastic) backendData.enthusiastic = newSettings.characteristics.enthusiastic;
        if (newSettings.characteristics.headersAndLists) backendData.headers_and_lists = newSettings.characteristics.headersAndLists;
        if (newSettings.characteristics.emoji) backendData.emoji = newSettings.characteristics.emoji;
      }
      if (newSettings.fastAnswers !== undefined) backendData.fast_answers = newSettings.fastAnswers;
      if (newSettings.customInstructions !== undefined) backendData.custom_instructions = newSettings.customInstructions;
      if (newSettings.aboutMe) {
        if (newSettings.aboutMe.nickname !== undefined) backendData.nickname = newSettings.aboutMe.nickname;
        if (newSettings.aboutMe.occupation !== undefined) backendData.occupation = newSettings.aboutMe.occupation;
        if (newSettings.aboutMe.moreAboutMe !== undefined) backendData.more_about_me = newSettings.aboutMe.moreAboutMe;
      }
      if (newSettings.memory) {
        if (newSettings.memory.saveMemories !== undefined) backendData.save_memories = newSettings.memory.saveMemories;
        if (newSettings.memory.referenceHistory !== undefined) backendData.reference_history = newSettings.memory.referenceHistory;
      }

      updatePersonalization(currentUser.id, backendData).catch(err => {
        console.error('Error updating personalization in backend:', err);
      });
    }
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
  };

  const normalizeDepartmentLabel = (value: string) => {
    const normalized = value?.toLowerCase() ?? "";
    if (normalized.includes("admin")) return "Admin";
    if (normalized.includes("export")) return "Export";
    if (normalized.includes("hr")) return "HR";
    return value || "Department";
  };

  const departmentLabel = normalizeDepartmentLabel(currentUser?.department_id ?? selectedDept);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const docsInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pptInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const restoreChatId = (location.state as { restoreChatId?: number } | null)?.restoreChatId;
    if (!restoreChatId) return;

    const found = chatHistory.find((c) => c.id === restoreChatId);
    if (found) {
      setMessages(found.messages);
      setCurrentChatId(found.id);
      setChatSessionId(found.id);
    }
  }, [location.state, chatHistory]);

  useEffect(() => {
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = "auto";
      ta.style.height = Math.min(ta.scrollHeight, 200) + "px";
    }
  }, [inputValue]);

  // ─── Bot Response Logic ───────────────────────────────────────────────────

  const getBotResponse = (_userText: string): {
    text: string;
    tableData?: TableData;
    diagramType?: Message["diagramType"];
    resumeCards?: ResumeCard[];
    showPortalLinks?: boolean;
    showExportDashboardButton?: boolean;
    employeeTable?: boolean;
  } => {
    return { text: "I’m ready to help. Please use the backend department workflow for the next response." };
  };

  const formatEmployeeQueryCell = (value: unknown): string => {
    if (value === null || value === undefined) {
      return "";
    }

    if (value instanceof Date) {
      return value.toLocaleString();
    }

    if (typeof value === "object") {
      try {
        return JSON.stringify(value);
      } catch {
        return String(value);
      }
    }

    return String(value);
  };

  const formatEmployeeQueryHeader = (header: string): string => {

    return header
      .replace(/_/g, " ")
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .replace(/\b\w/g, (match) => match.toUpperCase());
  };

  const convertEmployeeQueryResult = (result: EmployeeQueryResult): {
    text: string;
    tableData?: TableData;
    employeeTable?: boolean;
  } => {
    const headers =
      result.columns.length > 0
        ? result.columns
        : result.rows.length > 0
          ? Object.keys(result.rows[0] ?? {})
          : [];
    const tableHeaders = headers.map(formatEmployeeQueryHeader);
    const rows = result.rows.map((row) =>
      headers.map((header) => formatEmployeeQueryCell((row as Record<string, unknown>)[header]))
    );
    const rawRows = result.rows.map((row) => headers.map((header) => (row as Record<string, unknown>)[header]));

    return {
      text: result.answer,
      tableData: tableHeaders.length > 0 ? { headers: tableHeaders, rows, rawRows } : undefined,
      employeeTable: tableHeaders.length > 0,
    };
  };

  const resolveBotResponse = async (userText: string): Promise<{
    text: string;
    tableData?: TableData;
    diagramType?: Message["diagramType"];
    resumeCards?: ResumeCard[];
    showPortalLinks?: boolean;
    showExportDashboardButton?: boolean;
    employeeTable?: boolean;
  }> => {
    if (departmentLabel === "Admin" || departmentLabel === "HR") {
      try {
        const employeeResult = await queryEmployeeData(userText);
        return convertEmployeeQueryResult(employeeResult);
      } catch (error: any) {
        console.error("Employee query pipeline fallback:", error);
        const errorMsg = error instanceof Error ? error.message : String(error);
        if (
          !errorMsg.includes("does not look like an employee data query") &&
          !errorMsg.includes("fetch") && // Don't show network errors as chat messages
          !errorMsg.includes("Failed to fetch")
        ) {
          return { text: `⚠️ Pipeline Error: ${errorMsg}` };
        }
      }
    }

    return getBotResponse(userText);
  };

  // ─── Message Handlers ─────────────────────────────────────────────────────

  const handleSendMessage = async (e: React.FormEvent, overrideText?: string) => {
    e.preventDefault();
    const textToSend = overrideText ?? inputValue;
    if (!textToSend.trim() && attachedFiles.length === 0) return;

    let messageText = textToSend;
    if (attachedFiles.length > 0) {
      const fileNames = attachedFiles.map((f) => f.name).join(", ");
      messageText += `\n\n[Attached files: ${fileNames}]`;
    }

    const userMessage: Message = { id: Date.now(), text: messageText, sender: "user", timestamp: new Date() };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue("");
    setAttachedFiles([]);
    if (textareaRef.current) textareaRef.current.style.height = "auto";

    // Save user message to backend and get/create session
    let sessionId = chatSessionId;
    if (currentUser) {
      try {
        // Create chat session if it doesn't exist
        if (!sessionId) {
          const session = await createChatSession(
            currentUser.id,
            currentUser.department_id,
            textToSend.substring(0, 50) + (textToSend.length > 50 ? "..." : "")
          );
          sessionId = session.id;
          setChatSessionId(sessionId);
        }

        // Save user message
        await addMessage(sessionId, "user", { text: messageText });
      } catch (error) {
        console.error("Error saving user message:", error);
      }
    }

    // Use the sessionId we have (either from state or just created)
    const finalSessionId = sessionId;

    setTimeout(async () => {
      const response = await resolveBotResponse(textToSend);
      const botMessage: Message = {
        id: Date.now() + 1,
        text: response.text,
        sender: "bot",
        timestamp: new Date(),
        tableData: response.tableData,
        diagramType: response.diagramType,
        resumeCards: response.resumeCards,
        showPortalLinks: response.showPortalLinks,
        employeeTable: response.employeeTable,
      };

      // Save bot message to backend
      if (currentUser && finalSessionId) {
        try {
          await addMessage(finalSessionId, "assistant", response);
        } catch (error) {
          console.error("Error saving bot message:", error);
        }
      }

      setMessages((prev) => {
        const newMessages = [...prev, botMessage];
        if (currentChatId === null && prev.length === 1) {
          const newChat: ChatHistory = {
            id: finalSessionId || Date.now(), // Use the real database ID if available
            title: prev[0]?.text.substring(0, 40) + (prev[0]?.text.length > 40 ? "..." : ""),
            messages: newMessages,
            timestamp: new Date(),
          };
          setChatHistory((h) => [newChat, ...h]);
          setCurrentChatId(newChat.id);
        } else if (currentChatId !== null) {
          setChatHistory((h) => h.map((c) => (c.id === currentChatId ? { ...c, messages: newMessages } : c)));
        }
        return newMessages;
      });
    }, 800);
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate("/");
  };


  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setAttachedFiles([...attachedFiles, ...Array.from(e.target.files)]);
  };

  const removeFile = (index: number) => {
    setAttachedFiles(attachedFiles.filter((_, i) => i !== index));
  };

  const todayChats = chatHistory.filter((c) => c.timestamp.toDateString() === new Date().toDateString());
  const olderChats = chatHistory.filter((c) => c.timestamp.toDateString() !== new Date().toDateString());

  const handleNewChat = () => {
    if (messages.length > 0 && currentChatId === null) {
      const newChat: ChatHistory = { id: Date.now(), title: messages[0]?.text.substring(0, 30) + "..." || "New Chat", messages, timestamp: new Date() };
      setChatHistory([newChat, ...chatHistory]);
    }
    setMessages([]);
    setCurrentChatId(null);
    setChatSessionId(null);
  };

  const handleSelectChat = (chatId: number) => {
    const found = chatHistory.find((c) => c.id === chatId);
    if (found) {
      setMessages(found.messages);
      setCurrentChatId(chatId);
      setChatSessionId(chatId);
    }
  };

  // ─── Resume Card Renderer ─────────────────────────────────────────────────

  const renderResumeCards = (cards: ResumeCard[]) => {
    if (cards.length === 0)
      return <p className="text-sm text-gray-400 italic mt-1">No candidates found matching your filter.</p>;

    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-2">
        {cards.map((r, i) => {
          const statusColor =
            r.status === "Shortlisted" ? "text-green-700 bg-green-50 border-green-200" :
              r.status === "Rejected" ? "text-red-700 bg-red-50 border-red-200" :
                "text-yellow-700 bg-yellow-50 border-yellow-200";
          const barWidth =
            r.level === "Fresher" ? "10%" :
              r.level === "Junior" ? "25%" :
                r.level === "Mid-Level" ? "50%" : "80%";
          return (
            <div key={i} className="border border-gray-200 rounded-xl p-4 hover:border-[#010073]/30 hover:shadow-sm transition-all bg-white flex flex-col gap-3">
              {/* Top Row */}
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full flex items-center justify-center text-white text-sm font-semibold flex-shrink-0" style={{ backgroundColor: "#010073" }}>
                    {r.initials}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">{r.name}</p>
                    <p className="text-xs text-muted-foreground">{r.dept}</p>
                  </div>
                </div>
                <span className={`text-xs font-medium px-2.5 py-1 rounded-full border ${statusColor}`}>{r.status}</span>
              </div>
              {/* Experience Bar */}
              <div className="flex items-center gap-2">
                <span className="text-xs text-muted-foreground w-20 flex-shrink-0">Experience</span>
                <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: barWidth }} />
                </div>
                <span className="text-xs font-medium text-foreground w-24 text-right flex-shrink-0">{r.exp} · {r.level}</span>
              </div>
              {/* Skills */}
              <div className="flex flex-wrap gap-1.5">
                {r.skills.map((s, si) => (
                  <span key={si} className="text-xs px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 font-medium">{s}</span>
                ))}
              </div>
              {/* Actions */}
              <div className="flex gap-2 pt-1 border-t border-gray-100">
                <button className="flex-1 py-1.5 rounded-lg text-xs font-medium text-[#010073] border border-[#010073]/20 hover:bg-[#010073]/5 transition-colors">View CV</button>
                <button className="flex-1 py-1.5 rounded-lg text-xs font-medium text-white hover:opacity-90 transition-colors" style={{ backgroundColor: "#0dc74b" }}>Shortlist</button>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="h-screen w-full flex overflow-hidden bg-background" style={{ fontFamily: "Montserrat, sans-serif" }}>

      {/* ════════ SIDEBAR ════════ */}
      <aside className={`${sidebarOpen ? "w-64" : "w-0"} flex-shrink-0 bg-sidebar border-r border-border transition-all duration-300 overflow-hidden flex flex-col`}>
        <div className="flex items-center justify-between px-3 pt-4 pb-2">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 logo-vibrant" style={{ background: "linear-gradient(135deg, var(--primary), #0dc74b)" }}>
            <span className="text-white text-xs" style={{ fontFamily: "Squada One, sans-serif" }}>A</span>
          </div>
          <button onClick={handleNewChat} title="New chat" className="p-2 text-gray-500 hover:text-gray-900 hover:bg-gray-200 rounded-lg transition-colors">
            <PenSquare className="w-[18px] h-[18px]" />
          </button>
        </div>
        <div className="px-2 pb-2">
          <button className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-500 hover:bg-gray-200 rounded-lg transition-colors">
            <Search className="w-4 h-4" /><span>Search chats</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-2 space-y-4">
          {todayChats.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 px-3 py-1 mt-2">Today</p>
              {todayChats.map((chat) => (
                <button key={chat.id} onClick={() => handleSelectChat(chat.id)} className={`w-full text-left px-3 py-2 rounded-lg hover:bg-sidebar-accent/50 transition-colors ${currentChatId === chat.id ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground"}`}>
                  <p className="text-sm truncate">{chat.title}</p>
                </button>
              ))}
            </div>
          )}
          {olderChats.length > 0 && (
            <div>
              <p className="text-xs font-medium text-gray-400 px-3 py-1 mt-2">Previous 7 Days</p>
              {olderChats.map((chat) => (
                <button key={chat.id} onClick={() => handleSelectChat(chat.id)} className={`w-full text-left px-3 py-2 rounded-lg hover:bg-sidebar-accent/50 transition-colors ${currentChatId === chat.id ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground"}`}>
                  <p className="text-sm truncate">{chat.title}</p>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="px-2 pb-2">
          <button onClick={() => setUploadModalOpen(true)} className="w-full flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer hover:opacity-90" style={{ backgroundColor: "#0dc74b", color: "#fff" }}>
            <Upload className="w-4 h-4" /><span>Upload data</span>
          </button>
        </div>
        <div className="p-2 border-t border-gray-200 mt-auto">
          <Dialog.Root open={personalizationOpen} onOpenChange={setPersonalizationOpen}>
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button className="w-full flex items-center justify-between px-3 py-2 hover:bg-gray-200 rounded-lg transition-colors outline-none">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white font-medium text-xs" style={{ backgroundColor: "#010073" }}>
                      {currentUser ? getUserInitials(currentUser.name) : "U"}
                    </div>
                    <span className="text-sm text-gray-700 font-medium truncate">
                      {currentUser ? currentUser.name : "User"}
                    </span>
                  </div>
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content align="start" side="top" className="z-50 w-64 bg-popover rounded-xl shadow-[0_4px_24px_rgba(0,0,0,0.1)] border border-border p-2 text-sm font-medium text-popover-foreground" sideOffset={8}>
                  <DropdownMenu.Item className="px-3 py-2 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3 text-gray-900">
                    <div className="w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 text-white font-medium text-xs" style={{ backgroundColor: "#010073" }}>
                      {currentUser ? getUserInitials(currentUser.name) : "U"}
                    </div>
                    <span className="font-medium">{currentUser ? currentUser.name : "User"}</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Separator className="h-px bg-gray-100 my-1.5 mx-2" />
                  <Dialog.Trigger asChild>
                    <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                      <Sparkles className="w-4 h-4 text-gray-600" /><span>Personalization</span>
                    </DropdownMenu.Item>
                  </Dialog.Trigger>
                  <DropdownMenu.Item onSelect={() => setProfileModalOpen(true)} className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                    <User className="w-4 h-4 text-gray-600" /><span>Profile</span>
                  </DropdownMenu.Item>

                  <DropdownMenu.Separator className="h-px bg-gray-100 my-1.5 mx-2" />
                  <DropdownMenu.Item className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3">
                    <HelpCircle className="w-4 h-4 text-gray-600" /><span>Help</span>
                  </DropdownMenu.Item>
                  <DropdownMenu.Item onSelect={() => { localStorage.removeItem('user'); handleLogout(); }} className="px-3 py-2.5 hover:bg-gray-100 rounded-md cursor-pointer outline-none flex items-center gap-3 text-gray-700">
                    <LogOut className="w-4 h-4 text-gray-600" /><span>Log out</span>
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 bg-black/40 z-[100]" />
              <Dialog.Content className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-2xl max-h-[85vh] bg-white rounded-2xl shadow-xl z-[101] flex flex-col focus:outline-none" style={{ fontFamily: "sans-serif" }}>
                <div className="px-6 py-5 flex items-center justify-between sticky top-0 bg-white rounded-t-2xl z-10">
                  <Dialog.Title className="text-xl font-semibold text-gray-900">Personalization</Dialog.Title>
                  <Dialog.Description className="sr-only">Customize your chat personalization settings.</Dialog.Description>
                  <Dialog.Close className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"><X className="w-5 h-5" /></Dialog.Close>
                </div>
                <div className="flex-1 overflow-y-auto px-6 pb-6 space-y-8 text-[15px]">

                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <div className="flex items-start justify-between">
                      <div className="space-y-1 max-w-[80%]">
                        <label className="font-medium text-gray-900">Fast answers</label>
                        <p className="text-sm text-gray-500">globalerp can sometimes use its general knowledge to give fast, in-depth answers.</p>
                      </div>
                      <Switch.Root
                        checked={personalization.fastAnswers}
                        onCheckedChange={(checked) => updatePersonalizationState({ fastAnswers: checked })}
                        className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-[#0dc74b] outline-none cursor-pointer"
                      >
                        <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                      </Switch.Root>
                    </div>

                  </div>
                  <div className="space-y-6 border-b border-gray-100 pb-8">
                    <h3 className="text-lg font-medium text-gray-900">About you</h3>
                    <div className="space-y-2">
                      <label className="text-gray-900">Nickname</label>
                      <input
                        type="text"
                        value={personalization.aboutMe.nickname}
                        onChange={(e) => updatePersonalizationState({ aboutMe: { ...personalization.aboutMe, nickname: e.target.value } })}
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300"
                        placeholder="What should globalerp call you?"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-gray-900">Occupation</label>
                      <input
                        type="text"
                        value={personalization.aboutMe.occupation}
                        onChange={(e) => updatePersonalizationState({ aboutMe: { ...personalization.aboutMe, occupation: e.target.value } })}
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300"
                        placeholder="Home daycare manager"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-gray-900">More about you</label>
                      <textarea
                        value={personalization.aboutMe.moreAboutMe}
                        onChange={(e) => updatePersonalizationState({ aboutMe: { ...personalization.aboutMe, moreAboutMe: e.target.value } })}
                        className="w-full border border-gray-200 rounded-xl p-3 text-gray-900 placeholder:text-gray-400 focus:outline-none focus:border-gray-300 resize-none min-h-[60px]"
                        placeholder="Interests, values, or preferences to keep in mind"
                      />
                    </div>
                  </div>
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <h3 className="text-xl font-medium text-gray-900">Memory</h3>
                        <div className="w-4 h-4 rounded-full border border-gray-400 flex items-center justify-center text-gray-400 text-xs font-serif">?</div>
                      </div>
                      <button className="px-4 py-1.5 rounded-full border border-gray-200 text-sm font-medium hover:bg-gray-50">Manage</button>
                    </div>
                    <div className="space-y-6 border-b border-gray-100 pb-6">
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 max-w-[80%]"><label className="text-gray-900">Reference saved memories</label><p className="text-sm text-gray-500">Let globalerp save and use memories when responding.</p></div>
                        <Switch.Root
                          checked={personalization.memory.saveMemories}
                          onCheckedChange={(checked) => updatePersonalizationState({ memory: { ...personalization.memory, saveMemories: checked } })}
                          className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-[#0dc74b] outline-none cursor-pointer"
                        >
                          <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                        </Switch.Root>
                      </div>
                      <div className="flex items-start justify-between">
                        <div className="space-y-1 max-w-[80%]"><label className="text-gray-900">Reference chat history</label><p className="text-sm text-gray-500">Let globalerp reference all previous conversations when responding.</p></div>
                        <Switch.Root
                          checked={personalization.memory.referenceHistory}
                          onCheckedChange={(checked) => updatePersonalizationState({ memory: { ...personalization.memory, referenceHistory: checked } })}
                          className="w-11 h-6 bg-gray-200 rounded-full relative data-[state=checked]:bg-[#0dc74b] outline-none cursor-pointer"
                        >
                          <Switch.Thumb className="block w-5 h-5 bg-white rounded-full transition-transform translate-x-0.5 data-[state=checked]:translate-x-[22px] shadow-sm" />
                        </Switch.Root>
                      </div>
                    </div>
                    <p className="text-sm text-gray-500">globalerp may use Memory to personalize queries to search providers, such as Bing. <a href="#" className="underline hover:text-gray-700">Learn more</a></p>
                  </div>
                </div>
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
        </div>
      </aside>

      {/* ════════ UPLOAD DATA MODAL ════════ */}
      {uploadModalOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm" onClick={() => setUploadModalOpen(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-sm mx-4 p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground">Upload Data</h2>
              <button onClick={() => setUploadModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-3">
              {(departmentLabel === "Admin"
                ? [{ label: "Relieving Form", icon: "📄" }, { label: "Offer Letter Template", icon: "📝" }, { label: "Asset Management Form", icon: "💻" }]
                : departmentLabel === "HR"
                  ? [{ label: "Upload Company Policy", icon: "🏢" }, { label: "Upload Resumes", icon: "👤" }, { label: "Internal Issue Form", icon: "📋" }]
                  : [{ label: "Upload PDF", icon: "📕" }, { label: "Upload PPT / PPTX", icon: "📊" }, { label: "Upload DOCX", icon: "📘" }, { label: "Upload Image", icon: "🖼️" }, { label: "Upload Excel / Spreadsheet", icon: "📗" }, { label: "Add new person to project", icon: "🧑‍💼" }]
              ).map(({ label, icon }) => (
                <button key={label} onClick={() => {
                  if (label === "Add new person to project") { setUploadModalOpen(false); setAddPersonFormOpen(true); }
                  else if (label === "Asset Management Form" && departmentLabel === "Admin") { setUploadModalOpen(false); navigate("/asset-management"); }
                  else if (label === "Relieving Form" && departmentLabel === "Admin") { setUploadModalOpen(false); setRelievingFormOpen(true); }
                  else if (label === "Offer Letter Template" && departmentLabel === "Admin") { setUploadModalOpen(false); setOfferLetterFormOpen(true); }
                  else if (label === "Upload Company Policy" || label === "Upload Resumes") { setUploadModalOpen(false); setGenericUploadTitle(label); setGenericUploadOpen(true); }
                  else if (label === "Internal Issue Form") { setUploadModalOpen(false); setInternalIssueFormOpen(true); }
                }} className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-border hover:border-primary/50 hover:bg-primary/10 transition-colors text-left text-sm font-medium text-foreground">
                  <span className="text-base">{icon}</span>{label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}



      {/* ════════ GENERIC UPLOAD MODAL ════════ */}
      {genericUploadOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm" onClick={() => setGenericUploadOpen(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground">{genericUploadTitle}</h2>
              <button onClick={() => setGenericUploadOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setGenericUploadOpen(false); }} className="space-y-4">
              <div className="border-2 border-dashed border-border rounded-lg p-8 text-center hover:border-primary transition-colors cursor-pointer relative bg-secondary/30">
                <input type="file" multiple className="absolute inset-0 w-full h-full opacity-0 cursor-pointer" />
                <Upload className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
                <p className="text-sm font-medium text-foreground mb-1">Click to upload or drag and drop</p>
                <p className="text-xs text-muted-foreground">PDF, DOCX, XLSX up to 10MB</p>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setGenericUploadOpen(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#0dc74b" }}>Upload</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════ INTERNAL ISSUE FORM ════════ */}
      {internalIssueFormOpen && (
        <div className="fixed inset-0 bg-black/60 z-[100] flex items-center justify-center backdrop-blur-sm" onClick={() => setInternalIssueFormOpen(false)}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-md mx-4 p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-foreground">Internal Issue Form</h2>
              <button onClick={() => setInternalIssueFormOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setInternalIssueFormOpen(false); }} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Employee Name</label>
                <input type="text" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter employee name" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Issue Type</label>
                <select required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm">
                  <option value="">Select issue type</option>
                  <option>Payroll / Salary</option><option>Hardware / IT</option><option>Workplace Incident</option><option>Other</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Description</label>
                <textarea required rows={4} className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm resize-none" placeholder="Please describe the issue..." />
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setInternalIssueFormOpen(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#0dc74b" }}>Submit Issue</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════ ADD NEW PERSON FORM ════════ */}
      {addPersonFormOpen && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center" onClick={() => setAddPersonFormOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Add New Person to Project</h2>
              <button onClick={() => setAddPersonFormOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <form onSubmit={(e) => { e.preventDefault(); setAddPersonFormOpen(false); }} className="space-y-4">
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Full Name</label><input type="text" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter full name" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Role / Title</label><input type="text" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter role or title" /></div>
              <div><label className="block text-sm font-medium text-gray-700 mb-1.5">Email Address</label><input type="email" required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm" placeholder="Enter email address" /></div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Project Access Level</label>
                <select required className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#0dc74b] focus:border-transparent text-sm bg-white">
                  <option value="">Select access level...</option><option value="viewer">Viewer</option><option value="editor">Editor</option><option value="admin">Admin</option>
                </select>
              </div>
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setAddPersonFormOpen(false)} className="flex-1 px-4 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">Cancel</button>
                <button type="submit" className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors" style={{ backgroundColor: "#0dc74b" }}>Add Person</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ════════ ASSET MANAGEMENT FORM ════════ */}
      {assetFormOpen && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center p-4 overflow-y-auto" onClick={() => {
          setAssetFormOpen(false);
          setItAssetFormData(initialItAssetData);
          setGeneralAssetFormData(initialGeneralAssetData);
        }}>
          <div className="bg-card rounded-2xl shadow-2xl w-full max-w-2xl my-auto p-6 border border-border" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-primary">Asset Management Form</h2>
              <button onClick={() => {
                setAssetFormOpen(false);
                setItAssetFormData(initialItAssetData);
                setGeneralAssetFormData(initialGeneralAssetData);
              }} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-secondary text-muted-foreground transition-colors"><X className="w-5 h-5" /></button>
            </div>

            <div className="flex gap-2 mb-5">
              <button
                type="button"
                onClick={() => setAssetFormTab("Asset")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors border ${assetFormTab === "Asset" ? "bg-[#010073] text-white border-[#010073]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
              >
                Asset
              </button>
              <button
                type="button"
                onClick={() => setAssetFormTab("IT Asset")}
                className={`flex-1 py-2 text-sm font-medium rounded-lg transition-colors border ${assetFormTab === "IT Asset" ? "bg-[#0dc74b] text-white border-[#0dc74b]" : "bg-white text-gray-700 border-gray-300 hover:bg-gray-50"}`}
              >
                IT Asset
              </button>
            </div>

            <form onSubmit={(e) => {
              e.preventDefault();
              const existingRaw = localStorage.getItem("itAssetAssignments");
              const existing = existingRaw ? JSON.parse(existingRaw) : [];
              const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());

              const activeFormData = assetFormTab === "IT Asset" ? itAssetFormData : generalAssetFormData;

              existing.unshift({
                id,
                submittedAt: new Date().toISOString(),
                ...activeFormData,
              });
              localStorage.setItem("itAssetAssignments", JSON.stringify(existing));
              setAssetFormOpen(false);
              setItAssetFormData(initialItAssetData);
              setGeneralAssetFormData(initialGeneralAssetData);
            }} className="space-y-4">

              {assetFormTab === "IT Asset" && (
                <>
                  {/* Employee Details Section */}
                  <div className="bg-secondary/30 border border-border rounded-lg p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-primary mb-3">Employee Details</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Employee No.</label>
                        <input
                          type="text"
                          required
                          value={itAssetFormData.employeeId}
                          onChange={(e) => setItAssetFormData({ ...itAssetFormData, employeeId: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter Employee No."
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Employee Name</label>
                        <input
                          type="text"
                          required
                          value={itAssetFormData.employeeName}
                          onChange={(e) => setItAssetFormData({ ...itAssetFormData, employeeName: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter employee name"
                        />
                      </div>
                    </div>
                  </div>

                  {/* IT Assets Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#010073]">IT Assets to Assign</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setItAssetFormData({
                            ...itAssetFormData,
                            assets: [...itAssetFormData.assets, { assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", description: "", software: { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } } }]
                          });
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors hover:opacity-90"
                        style={{ backgroundColor: "#0dc74b" }}
                      >
                        <Plus className="w-4 h-4" />
                        Add Asset
                      </button>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                      {itAssetFormData.assets.map((asset, index) => (
                        <div key={index} className="bg-white border-2 border-gray-200 rounded-lg p-4 relative">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">IT Asset {index + 1}</span>
                            {itAssetFormData.assets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setItAssetFormData({
                                    ...itAssetFormData,
                                    assets: itAssetFormData.assets.filter((_, i) => i !== index)
                                  });
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                                title="Remove this asset"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset Name</label>
                              <select
                                required
                                value={asset.assetName}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].assetName = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                              >
                                <option value="">Select an asset</option>
                                <option value="Laptop">Laptop</option>
                                <option value="Desktop">Desktop</option>
                                <option value="Mouse">Mouse</option>
                                <option value="Keyboard">Keyboard</option>
                                <option value="Monitor">Monitor</option>
                                <option value="Printer">Printer</option>
                                <option value="Scanner">Scanner</option>
                                <option value="Mobile">Mobile</option>
                                <option value="Tablet">Tablet</option>
                                <option value="Docking Station">Docking Station</option>
                                <option value="Headset">Headset</option>
                                <option value="UPS">UPS</option>
                                <option value="Network Switch">Network Switch</option>
                                <option value="Router">Router</option>
                                <option value="Server">Server</option>
                                <option value="External HDD">External HDD</option>
                                <option value="Pendrive">Pendrive</option>
                              </select>
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Model Name (Optional)</label>
                              <input
                                type="text"
                                value={asset.modelName}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].modelName = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm placeholder-gray-400"
                                placeholder="e.g. Dell Latitude 5420, HP ProBook"
                              />
                            </div>
                          </div>

                          {asset.assetName === "Laptop" && (
                            <div className="mt-4 p-4 border border-amber-200 bg-amber-50 rounded-lg">
                              <h4 className="text-sm font-semibold text-gray-800 mb-3">Software Requirements</h4>
                              <div className="grid grid-cols-1 gap-4">
                                {[
                                  { key: 'msOffice', label: 'MS Office' },
                                  { key: 'zwcad', label: 'ZWCAD' },
                                  { key: 'msp', label: 'MSP' },
                                  { key: 'revit', label: 'Revit' }
                                ].map((sw) => (
                                  <div key={sw.key} className="flex flex-col gap-2">
                                    <label className="flex items-center gap-2 text-sm text-gray-700 font-medium cursor-pointer w-max">
                                      <input
                                        type="checkbox"
                                        checked={asset.software?.[sw.key]?.selected || false}
                                        onChange={(e) => {
                                          const updatedAssets = [...itAssetFormData.assets];
                                          if (!updatedAssets[index].software) {
                                            updatedAssets[index].software = { msOffice: { selected: false, productKey: "", expiryDate: "" }, zwcad: { selected: false, productKey: "", expiryDate: "" }, msp: { selected: false, productKey: "", expiryDate: "" }, revit: { selected: false, productKey: "", expiryDate: "" } };
                                          }
                                          updatedAssets[index].software[sw.key].selected = e.target.checked;
                                          setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                        }}
                                        className="w-4 h-4 rounded border-gray-300 text-[#010073] focus:ring-[#010073] cursor-pointer"
                                      />
                                      {sw.label}
                                    </label>
                                    {asset.software?.[sw.key]?.selected && (
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 ml-6">
                                        <input
                                          type="text"
                                          placeholder="Product Key"
                                          value={asset.software[sw.key].productKey}
                                          onChange={(e) => {
                                            const updatedAssets = [...itAssetFormData.assets];
                                            updatedAssets[index].software[sw.key].productKey = e.target.value;
                                            setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                          }}
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                                        />
                                        <input
                                          type="date"
                                          value={asset.software[sw.key].expiryDate}
                                          onChange={(e) => {
                                            const updatedAssets = [...itAssetFormData.assets];
                                            updatedAssets[index].software[sw.key].expiryDate = e.target.value;
                                            setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                          }}
                                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                                        />
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset ID</label>
                              <input
                                type="text"
                                required
                                value={asset.assetId}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].assetId = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                                placeholder="Enter unique asset ID"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Date Assigned</label>
                              <input
                                type="date"
                                required
                                value={asset.dateAssigned}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].dateAssigned = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Warranty(optional)</label>
                              <input
                                type="date"
                                required
                                value={asset.dateExpires}
                                onChange={(e) => {
                                  const updatedAssets = [...itAssetFormData.assets];
                                  updatedAssets[index].dateExpires = e.target.value;
                                  setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                          </div>
                          <div className="mt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description (Optional)</label>
                            <textarea
                              value={asset.description}
                              onChange={(e) => {
                                const updatedAssets = [...itAssetFormData.assets];
                                updatedAssets[index].description = e.target.value;
                                setItAssetFormData({ ...itAssetFormData, assets: updatedAssets });
                              }}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm resize-none"
                              placeholder="Add any additional notes about this asset"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              {assetFormTab === "Asset" && (
                <>
                  {/* Vendor Details Section */}
                  <div className="bg-secondary/30 border border-border rounded-lg p-4 space-y-4">
                    <h3 className="text-sm font-semibold text-primary mb-3">Vendor Details</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Name</label>
                        <input
                          type="text"
                          value={generalAssetFormData.vendorName}
                          onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorName: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter vendor name"
                        />
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Phone</label>
                        <input
                          type="text"
                          value={generalAssetFormData.vendorPhone}
                          onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorPhone: e.target.value })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                          placeholder="Enter vendor phone"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-sm font-medium text-gray-700 mb-1.5">Vendor Address</label>
                        <textarea
                          value={generalAssetFormData.vendorAddress}
                          onChange={(e) => setGeneralAssetFormData({ ...generalAssetFormData, vendorAddress: e.target.value })}
                          rows={3}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm resize-none placeholder-gray-400"
                          placeholder="Enter vendor office address..."
                        />
                      </div>
                    </div>
                  </div>

                  {/* General Assets Section */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-[#010073]">Assets to Assign</h3>
                      <button
                        type="button"
                        onClick={() => {
                          setGeneralAssetFormData({
                            ...generalAssetFormData,
                            assets: [...generalAssetFormData.assets, { assetType: "", assetName: "", modelName: "", assetId: "", dateAssigned: "", dateExpires: "", warrantyDate: "", maintenanceDate: "", description: "" }]
                          });
                        }}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white transition-colors hover:opacity-90"
                        style={{ backgroundColor: "#0dc74b" }}
                      >
                        <Plus className="w-4 h-4" />
                        Add Asset
                      </button>
                    </div>

                    <div className="space-y-4 max-h-[400px] overflow-y-auto pr-2">
                      {generalAssetFormData.assets.map((asset, index) => (
                        <div key={index} className="bg-white border-2 border-gray-200 rounded-lg p-4 relative">
                          <div className="flex items-center justify-between mb-3">
                            <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Asset {index + 1}</span>
                            {generalAssetFormData.assets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setGeneralAssetFormData({
                                    ...generalAssetFormData,
                                    assets: generalAssetFormData.assets.filter((_, i) => i !== index)
                                  });
                                }}
                                className="w-7 h-7 flex items-center justify-center rounded-lg hover:bg-red-50 text-red-500 transition-colors"
                                title="Remove this asset"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>

                          <div className="mb-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset Type</label>
                            <select
                              required
                              value={asset.assetType}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].assetType = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm bg-white"
                            >
                              <option value="">Select Asset Type</option>
                              <option value="Appliance">Appliance</option>
                              <option value="Office Appliance">Office Appliance</option>
                              <option value="Office Equipment">Office Equipment</option>
                              <option value="Pantry Appliance">Pantry Appliance</option>
                              <option value="Electrical Appliance">Electrical Appliance</option>
                              <option value="Furniture">Furniture</option>
                              <option value="Electronics">Electronics</option>
                              <option value="IT Peripheral">IT Peripheral</option>
                              <option value="Machinery">Machinery</option>
                              <option value="Vehicle">Vehicle</option>
                              <option value="Safety Equipment">Safety Equipment</option>
                              <option value="Storage Equipment">Storage Equipment</option>
                              <option value="HVAC">HVAC</option>
                              <option value="Generator">Generator</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset Name</label>
                              <input
                                type="text"
                                required
                                value={asset.assetName}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].assetName = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                                placeholder="Enter asset name"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Model Name (Optional)</label>
                              <input
                                type="text"
                                value={asset.modelName}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].modelName = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm placeholder-gray-400"
                                placeholder="e.g. Godrej AC, Samsung Fridge"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Asset ID</label>
                              <input
                                type="text"
                                required
                                value={asset.assetId}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].assetId = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                                placeholder="Enter unique asset ID"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Date Assigned</label>
                              <input
                                type="date"
                                required
                                value={asset.dateAssigned}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].dateAssigned = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Warranty(optional)</label>
                              <input
                                type="date"
                                required
                                value={asset.dateExpires}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].dateExpires = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-1.5">Maintenance Date</label>
                              <input
                                type="date"
                                value={asset.maintenanceDate}
                                onChange={(e) => {
                                  const updatedAssets = [...generalAssetFormData.assets];
                                  updatedAssets[index].maintenanceDate = e.target.value;
                                  setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                                }}
                                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm"
                              />
                            </div>
                          </div>
                          <div className="mt-4">
                            <label className="block text-sm font-medium text-gray-700 mb-1.5">Description (Optional)</label>
                            <textarea
                              value={asset.description}
                              onChange={(e) => {
                                const updatedAssets = [...generalAssetFormData.assets];
                                updatedAssets[index].description = e.target.value;
                                setGeneralAssetFormData({ ...generalAssetFormData, assets: updatedAssets });
                              }}
                              rows={3}
                              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#010073] focus:border-transparent text-sm resize-none"
                              placeholder="Add any additional notes about this asset"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setAssetFormOpen(false);
                    setItAssetFormData(initialItAssetData);
                    setGeneralAssetFormData(initialGeneralAssetData);
                  }}
                  className="flex-1 px-4 py-2.5 border border-[#010073] rounded-lg text-sm font-medium text-[#010073] hover:bg-blue-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90"
                  style={{ backgroundColor: "#010073" }}
                >
                  Assign {assetFormTab === "IT Asset" ? itAssetFormData.assets.length : generalAssetFormData.assets.length} Asset{(assetFormTab === "IT Asset" ? itAssetFormData.assets.length : generalAssetFormData.assets.length) > 1 ? 's' : ''}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* ════════ ONBOARDING FORM ════════ */}
      <OnboardingFormModal open={onboardingFormOpen} onClose={() => setOnboardingFormOpen(false)} />

      {/* ════════ OFFER LETTER FORM ════════ */}
      {offerLetterFormOpen && (
        <OfferLetterForm
          onClose={() => setOfferLetterFormOpen(false)}
          onSubmit={(data) => {
            setOfferLetterData(data);
            setOfferLetterFormOpen(false);
          }}
        />
      )}

      {/* ════════ OFFER LETTER OUTPUT ════════ */}
      {offerLetterData && (
        <OfferLetterOutput
          data={offerLetterData}
          onClose={() => setOfferLetterData(null)}
        />
      )}

      {/* ════════ RELIEVING FORM ════════ */}
      {relievingFormOpen && (
        <RelievingForm
          onClose={() => setRelievingFormOpen(false)}
          onSubmit={(data) => {
            setRelievingData(data);
            setRelievingFormOpen(false);
          }}
        />
      )}

      {/* ════════ RELIEVING OUTPUT ════════ */}
      {relievingData && (
        <RelievingOutput
          data={relievingData}
          onClose={() => setRelievingData(null)}
        />
      )}

      {/* ════════ PROFILE MODAL ════════ */}
      {profileModalOpen && (
        <div className="fixed inset-0 bg-black/40 z-[100] flex items-center justify-center" onClick={() => setProfileModalOpen(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md mx-4 p-6" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-lg font-semibold text-gray-900">Employee Profile</h2>
              <button onClick={() => setProfileModalOpen(false)} className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"><X className="w-5 h-5" /></button>
            </div>
            <div className="space-y-4">
              <div className="flex justify-center mb-4">
                <div className="w-20 h-20 rounded-full flex items-center justify-center text-white font-semibold text-2xl" style={{ backgroundColor: "#010073" }}>
                  {currentUser ? getUserInitials(currentUser.name) : "SK"}
                </div>
              </div>
              {[
                { label: "Employee No.", value: currentUser?.employee_id ?? "—" },
                { label: "Name", value: currentUser?.name ?? "—" },
                { label: "Department", value: currentUser?.department_id ?? selectedDept },
                { label: "Email ID", value: currentUser?.email ?? "—" }
              ].map(({ label, value }) => (
                <div key={label}><label className="block text-sm font-medium text-gray-500 mb-1">{label}</label><p className="text-sm text-gray-900 font-medium">{value}</p></div>
              ))}
              <div className="pt-4 space-y-3">
                <button onClick={() => setProfileModalOpen(false)} className="w-full px-4 py-2.5 rounded-lg text-sm font-medium text-white transition-colors hover:opacity-90" style={{ backgroundColor: "#0dc74b" }}>Close</button>
              </div>
            </div>
          </div>
        </div>
      )}



      {/* ════════ MAIN PANEL ════════ */}
      <div className="flex-1 flex flex-col min-w-0 bg-background">
        <header className="flex items-center justify-between px-4 py-3 border-b border-border">
          <div className="flex items-center gap-2">
            <button onClick={() => setSidebarOpen(!sidebarOpen)} className="p-2 text-gray-500 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"><Menu className="w-5 h-5" /></button>
            <img src={isDark ? logoDark : logo} alt="Company Logo" className="h-9 w-auto" />
            <div className="relative flex items-center px-3 py-1.5 rounded-xl">
              <span className="text-foreground font-semibold" style={{ fontFamily: "Montserrat, sans-serif", fontSize: "1rem" }}>{departmentLabel}</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {departmentLabel === "Admin" && (
              <Link
                to="/admin-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Admin Dashboard</span>
              </Link>
            )}
            {departmentLabel === "Export" && (
              <Link
                to="/export-dashboard"
                className="flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg text-white transition-all shadow-sm hover:shadow-md cursor-pointer hover:opacity-95"
                style={{ backgroundColor: "#0dc74b" }}
              >
                <LayoutDashboard className="w-4 h-4" />
                <span>Export Dashboard</span>
              </Link>
            )}
            <button onClick={handleLogout} className="flex items-center gap-2 px-3 py-2 text-sm text-muted-foreground hover:text-foreground hover:bg-secondary rounded-lg transition-colors border border-transparent hover:border-border">
              <LogOut className="w-4 h-4" /><span className="hidden sm:inline">Logout</span>
            </button>
            <ThemeToggle />
          </div>
        </header>

        <div className="flex-1 overflow-y-auto" onClick={() => { setFileOptionsOpen(false); }}>
          {messages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center px-6 py-12">
              <div className="flex flex-col items-center mb-8">
                <span style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", fontSize: "2.5rem", letterSpacing: "0.05em", lineHeight: 1 }}>globalerp</span>
                <span style={{ fontFamily: "Montserrat, sans-serif", color: "#0dc74b", fontSize: "0.85rem", letterSpacing: "0.1em", marginTop: "4px", fontWeight: 600 }}>by company.ai</span>
              </div>
              <h1 className="text-4xl text-center mb-3" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)" }}>What's on your mind today?</h1>
              <p className="text-sm text-gray-400 mb-3 text-center max-w-xl">Type your question below and let the backend handle your department workflow.</p>
            </div>
          ) : (
            <div className="max-w-4xl mx-auto py-8 px-4 space-y-8">
              {messages.map((message) => (
                <div key={message.id}>
                  {message.sender === "user" ? (
                    <div className="flex justify-end">
                      <div className="max-w-[70%] rounded-2xl px-4 py-3 text-sm leading-relaxed text-white" style={{ backgroundColor: "#010073" }}>
                        <p className="whitespace-pre-wrap">{message.text}</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <p className="text-sm font-semibold" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", letterSpacing: "0.02em" }}>{departmentLabel} AI</p>
                      <p className="text-sm text-foreground leading-relaxed">{message.text}</p>

                      {/* Table */}
                      {message.tableData && !message.showPortalLinks && (
                        <div className="flex flex-col gap-2">
                          <div className="w-full overflow-x-auto rounded-xl border border-border shadow-sm bg-card">
                            <table className="w-full text-sm border-collapse">
                              <thead>
                                <tr style={{ backgroundColor: "#010073" }}>
                                  {message.tableData.headers.map((h, i) => (
                                    <th key={i} className="px-4 py-3 text-left text-white font-medium whitespace-nowrap" style={{ fontFamily: "Montserrat, sans-serif" }}>{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {message.tableData.rows.map((row, ri) => (
                                  <tr key={ri} className="border-t border-border hover:bg-secondary transition-colors" style={{ backgroundColor: ri % 2 === 0 ? "transparent" : "var(--secondary)" }}>
                                    {row.map((cell, ci) => {
                                      const headerLabel = message.tableData?.headers[ci] ?? "";
                                      const rawRow = message.tableData?.rawRows?.[ri] ?? [];
                                      const isEmployeeNameColumn = message.employeeTable && /^(employee name|name)$/i.test(headerLabel);
                                      const idColumnIndex = message.tableData?.headers.findIndex((h) => /emp\s*no|empno|employee\s*number|employee\s*id|emp\s*id/i.test(h)) ?? -1;
                                      const rawEmpId = idColumnIndex >= 0 ? rawRow[idColumnIndex] : null;
                                      const fallbackEmpId = idColumnIndex >= 0 ? row[idColumnIndex] : null;
                                      const empId = rawEmpId ?? fallbackEmpId;
                                      const safeEmpId = empId == null ? "" : String(empId).trim();

                                      return (
                                        <td key={ci} className="px-4 py-3 text-foreground whitespace-nowrap">
                                          {isEmployeeNameColumn && safeEmpId ? (
                                            <button
                                              type="button"
                                              className="font-medium hover:underline cursor-pointer transition-colors text-primary text-left"
                                              style={{ textDecoration: "underline" }}
                                              onClick={() =>
                                                navigate(`/employee/${encodeURIComponent(safeEmpId)}`, {
                                                  state: { fromChat: true, chatId: currentChatId ?? chatSessionId ?? null },
                                                })
                                              }
                                            >
                                              {cell}
                                            </button>
                                          ) : ci === 0 ? (
                                            <span className="font-medium text-foreground">{cell}</span>
                                          ) : (
                                            cell
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="flex justify-end">
                            <TableExportMenu tableData={message.tableData} title={message.text.split(".")[0] ?? "Export"} />
                          </div>
                        </div>
                      )}

                      {/* Diagram */}
                      {message.diagramType && <DiagramRenderer type={message.diagramType} />}

                      {/* Export Portal Links */}
                      {message.showPortalLinks && message.tableData && (
                        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                          {message.tableData.rows.map((row, idx) => {
                            const portalName = row[1];
                            const purpose = row[2];
                            const url = row[3];
                            const loginRequired = row[4];

                            return (
                              <div
                                key={idx}
                                className="p-4 bg-white border border-gray-200 rounded-xl hover:border-[#0dc74b] hover:shadow-md transition-all cursor-pointer group"
                                onClick={() => window.open(`https://${url}`, "_blank")}
                              >
                                <div className="flex items-start justify-between mb-2">
                                  <h4 className="text-sm font-semibold text-[#010073] group-hover:text-[#0dc74b] transition-colors line-clamp-2">
                                    {portalName}
                                  </h4>
                                  {loginRequired.includes("Yes") && (
                                    <span className="text-xs bg-[#010073] bg-opacity-10 text-[#010073] px-2 py-0.5 rounded-full whitespace-nowrap ml-2">
                                      🔐 Login
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-gray-600 mb-3 line-clamp-2">
                                  {purpose}
                                </p>
                                <div className="flex items-center justify-between">
                                  <span className="text-xs text-[#0dc74b] font-medium truncate">
                                    {url}
                                  </span>
                                  <svg
                                    className="w-4 h-4 text-gray-400 group-hover:text-[#0dc74b] transition-colors flex-shrink-0 ml-2"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24"
                                  >
                                    <path
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      strokeWidth={2}
                                      d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
                                    />
                                  </svg>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {/* Resume Cards */}
                      {message.resumeCards !== undefined && renderResumeCards(message.resumeCards)}


                    </div>
                  )}
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        {/* Input Area */}
        <div className="px-4 pb-5 pt-2" onClick={() => { setFileOptionsOpen(false); }}>
          <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto">
            {attachedFiles.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-2 px-1">
                {attachedFiles.map((file, index) => (
                  <div key={index} className="flex items-center gap-1.5 bg-gray-100 border border-gray-200 rounded-lg px-3 py-1.5 text-xs text-gray-700">
                    <Paperclip className="w-3 h-3 text-gray-400" />
                    <span className="max-w-[120px] truncate">{file.name}</span>
                    <button type="button" onClick={() => removeFile(index)} className="ml-1 text-gray-400 hover:text-gray-700 transition-colors"><X className="w-3 h-3" /></button>
                  </div>
                ))}
              </div>
            )}
            <div className="border border-gray-300 rounded-2xl bg-white shadow-sm focus-within:border-gray-400 transition-colors">
              <textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSendMessage(e as unknown as React.FormEvent); } }}
                placeholder="Ask anything..."
                rows={1}
                className="w-full px-4 pt-3.5 pb-1 resize-none outline-none bg-transparent text-sm text-foreground placeholder-muted-foreground leading-relaxed"
                style={{ minHeight: "52px", maxHeight: "200px", fontFamily: "Montserrat, sans-serif" }}
              />
              <div className="flex items-center justify-between px-3 pb-3 pt-1">
                <div className="flex items-center gap-1 relative">
                  <input ref={fileInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" />
                  <input ref={pdfInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept=".pdf" />
                  <input ref={docsInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept=".doc,.docx" />
                  <input ref={imageInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept="image/*" />
                  <input ref={pptInputRef} type="file" multiple onChange={handleFileSelect} className="hidden" accept=".ppt,.pptx" />
                  <button type="button" onClick={(e) => { e.stopPropagation(); setFileOptionsOpen(!fileOptionsOpen); }} title="Attach files" className="w-8 h-8 flex items-center justify-center text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors">
                    <Plus className="w-5 h-5" />
                  </button>
                  {fileOptionsOpen && (
                    <div className="absolute bottom-full left-0 mb-2 w-48 bg-white border border-gray-200 rounded-xl shadow-lg z-50 py-1" onClick={(e) => e.stopPropagation()}>
                      {[{ icon: "📕", label: "Upload PDF", ref: pdfInputRef }, { icon: "📘", label: "Upload DOCS", ref: docsInputRef }, { icon: "🖼️", label: "Upload Image", ref: imageInputRef }, { icon: "📊", label: "Upload PPT", ref: pptInputRef }].map(({ icon, label, ref }) => (
                        <button key={label} type="button" onClick={() => { ref.current?.click(); setFileOptionsOpen(false); }} className="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-3">
                          <span className="text-base">{icon}</span>{label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <button type="submit" disabled={!inputValue.trim() && attachedFiles.length === 0} className="w-8 h-8 flex items-center justify-center rounded-full text-white transition-all disabled:opacity-25" style={{ backgroundColor: inputValue.trim() || attachedFiles.length > 0 ? "#010073" : "#9ca3af" }} title="Send">
                  <ArrowUp className="w-4 h-4" />
                </button>
              </div>
            </div>
            <p className="text-center text-xs text-gray-400 mt-2">Company AI can make mistakes. Please verify important information.</p>
          </form>
        </div>
      </div>
    </div>
  );
}
