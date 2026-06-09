const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'chat.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Inject the state
const stateInjection = `  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStatusIndex, setLoadingStatusIndex] = useState(0);
  const loadingStatuses = [
    "Analyzing query...",
    "Searching company database...",
    "Cross-referencing documents...",
    "Generating deep insights..."
  ];
  useEffect(() => {
    let interval: any;
    if (isGenerating) {
      setLoadingStatusIndex(0);
      interval = setInterval(() => {
        setLoadingStatusIndex(prev => Math.min(prev + 1, loadingStatuses.length - 1));
      }, 1200);
    }
    return () => clearInterval(interval);
  }, [isGenerating]);`;

content = content.replace('  const [isGenerating, setIsGenerating] = useState(false);', stateInjection);

// Replace the loading bubble
const oldLoading = `{isGenerating && (
                <div className="flex flex-col gap-3 animate-pulse">
                  <p className="text-sm font-semibold" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", letterSpacing: "0.02em" }}>{departmentLabel} AI</p>
                  <div className="flex space-x-1.5 items-center bg-secondary w-16 h-8 rounded-2xl px-4">
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                    <div className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                  </div>
                </div>
              )}`;

const newLoading = `{isGenerating && (
                <div className="flex flex-col gap-3 animate-pulse">
                  <p className="text-sm font-semibold" style={{ fontFamily: "Squada One, sans-serif", color: "var(--primary)", letterSpacing: "0.02em" }}>{departmentLabel} AI</p>
                  <div className="flex items-center gap-3 bg-secondary w-fit h-10 rounded-2xl px-4 shadow-sm border border-border">
                    <div className="flex space-x-1.5 items-center">
                      <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></div>
                      <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></div>
                      <div className="w-1.5 h-1.5 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></div>
                    </div>
                    <span className="text-xs font-medium text-muted-foreground whitespace-nowrap transition-all duration-300">
                      {loadingStatuses[loadingStatusIndex]}
                    </span>
                  </div>
                </div>
              )}`;

// In case there are multiple
let newContent = content;
while(newContent.includes(oldLoading)) {
  newContent = newContent.replace(oldLoading, newLoading);
}

fs.writeFileSync(filePath, newContent);
console.log('loading UI patched');
