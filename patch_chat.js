const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend/src/app/components/chat.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Patch resolveBotResponse signature
content = content.replace(
  `const resolveBotResponse = async (userText: string, signal?: AbortSignal): Promise<{`,
  `const resolveBotResponse = async (userText: string, signal?: AbortSignal, onChunk?: (chunk: string) => void): Promise<{`
);

// Patch queryRAG call
content = content.replace(
  `const ragResponse = await queryRAG(userText, currentUser?.department_id ?? selectedDept, 10, [], lastCloudinaryUrl ?? undefined, signal);`,
  `const ragResponse = await queryRAG(userText, currentUser?.department_id ?? selectedDept, 10, [], lastCloudinaryUrl ?? undefined, signal, onChunk);`
);

// Patch handleSendMessage
const oldHandleSendMessageBlock = `
    setTimeout(async () => {
      // If the user only attached files without typing a query, show upload confirmation
      // instead of sending an empty query to the pipeline
      let response: {
        text: string;
        tableData?: TableData;
        diagramType?: Message["diagramType"];
        resumeCards?: ResumeCard[];
        showPortalLinks?: boolean;
        showExportDashboardButton?: boolean;
        employeeTable?: boolean;
        showVendorManagementButton?: boolean;
      };

      if (!textToSend.trim()) {
        response = {
          text: "✅ File uploaded and ingested successfully! You can now ask questions about the data, or say something like **\\"save this data in the database\\"** to import it.",
        };
      } else {
        response = await resolveBotResponse(textToSend, signal);
      }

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

        showVendorManagementButton: response.showVendorManagementButton,      };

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
      setIsGenerating(false);
    }, 800);
`;

const newHandleSendMessageBlock = `
    setTimeout(async () => {
      const botMessageId = Date.now() + 1;
      
      // Inject placeholder immediately for fast TTFT feedback
      setMessages((prev) => [...prev, {
        id: botMessageId,
        text: "",
        sender: "bot",
        timestamp: new Date(),
      }]);

      let response: {
        text: string;
        tableData?: TableData;
        diagramType?: Message["diagramType"];
        resumeCards?: ResumeCard[];
        showPortalLinks?: boolean;
        showExportDashboardButton?: boolean;
        employeeTable?: boolean;
        showVendorManagementButton?: boolean;
      };

      if (!textToSend.trim()) {
        response = {
          text: "✅ File uploaded and ingested successfully! You can now ask questions about the data, or say something like **\\"save this data in the database\\"** to import it.",
        };
      } else {
        const onChunk = (chunk: string) => {
           setMessages((prev) => prev.map((msg) => msg.id === botMessageId ? { ...msg, text: msg.text + chunk } : msg));
        };
        response = await resolveBotResponse(textToSend, signal, onChunk);
      }

      const botMessage: Message = {
        id: botMessageId,
        text: response.text,
        sender: "bot",
        timestamp: new Date(),
        tableData: response.tableData,
        diagramType: response.diagramType,
        resumeCards: response.resumeCards,
        showPortalLinks: response.showPortalLinks,
        employeeTable: response.employeeTable,
        showVendorManagementButton: response.showVendorManagementButton,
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
        const newMessages = prev.map((msg) => msg.id === botMessageId ? botMessage : msg);
        if (currentChatId === null && newMessages.filter(m => m.sender === 'user').length === 1) {
          const firstUserMsg = newMessages.find(m => m.sender === 'user');
          const newChat: ChatHistory = {
            id: finalSessionId || Date.now(),
            title: firstUserMsg?.text.substring(0, 40) + (firstUserMsg?.text.length > 40 ? "..." : ""),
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
      setIsGenerating(false);
    }, 100); // Reduced artificial delay to stream faster
`;

if (content.includes("setTimeout(async () => {")) {
  content = content.replace(oldHandleSendMessageBlock, newHandleSendMessageBlock);
  fs.writeFileSync(filePath, content);
  console.log("patched chat.tsx");
} else {
  console.log("Could not find block in chat.tsx");
}
