export type AppLanguage = "en" | "mr" | "hi";

export const TRANSLATIONS: Record<
  AppLanguage,
  {
    fileTab: string;
    ticketsTab: string;
    promptTitle: string;
    placeholder: string;
    anonymousToggle: string;
    analyzeBtn: string;
    analyzing: string;
    confirmCardTitle: string;
    confirmSubmitBtn: string;
    editBtn: string;
    listenBtn: string;
    myTicketsTitle: string;
    confirmFixBtn: string;
    disputeBtn: string;
    disputePlaceholder: string;
  }
> = {
  en: {
    fileTab: "File Complaint",
    ticketsTab: "My Tickets",
    promptTitle: "Describe your issue in English, Marathi, or Hindi",
    placeholder: "e.g. Pipeline leaking near CIDCO road for 3 days...",
    anonymousToggle: "Hide my identity (Anonymous)",
    analyzeBtn: "Prepare Draft with AI",
    analyzing: "Analyzing...",
    confirmCardTitle: "Confirm Structured Complaint Draft",
    confirmSubmitBtn: "Confirm & Submit Ticket",
    editBtn: "Edit",
    listenBtn: "Listen (TTS)",
    myTicketsTitle: "My Submitted Grievances",
    confirmFixBtn: "Confirm Resolved",
    disputeBtn: "Dispute & Reopen",
    disputePlaceholder: "Why is this issue still unresolved?",
  },
  mr: {
    fileTab: "तक्रार नोंदवा",
    ticketsTab: "माझ्या तक्रारी",
    promptTitle: "तुमची तक्रार मराठी, हिंदी किंवा इंग्रजीत लिहा किंवा बोला",
    placeholder: "उदा. सिडको रोडजवळ पाण्याची पाईपलाईन गळत आहे...",
    anonymousToggle: "माझी ओळख लपवा (गोपनीय)",
    analyzeBtn: "AI मसुदा तयार करा",
    analyzing: "तपासत आहे...",
    confirmCardTitle: "तक्रारीचा मसुदा तपासून निश्चित करा",
    confirmSubmitBtn: "निश्चित करा आणि पाठवा",
    editBtn: "बदला",
    listenBtn: "ऐका (TTS)",
    myTicketsTitle: "माझ्या नोंदवलेल्या तक्रारी",
    confirmFixBtn: "निराकरण मान्य करा",
    disputeBtn: "आक्षेप नोंदवा / पुन्हा उघडा",
    disputePlaceholder: "समस्या अद्याप का सुटली नाही ते लिहा...",
  },
  hi: {
    fileTab: "शिकायत दर्ज करें",
    ticketsTab: "मेरी शिकायतें",
    promptTitle: "अपनी समस्या हिंदी, मराठी या अंग्रेजी में लिखें या बोलें",
    placeholder: "उदा. सिडको रोड के पास पानी की पाइपलाइन लीक हो रही है...",
    anonymousToggle: "मेरी पहचान गुप्त रखें",
    analyzeBtn: "AI ड्राफ्ट तैयार करें",
    analyzing: "जांच हो रही है...",
    confirmCardTitle: "शिकायत ड्राफ्ट की पुष्टि करें",
    confirmSubmitBtn: "पुष्टि करें और सबमिट करें",
    editBtn: "संपादित करें",
    listenBtn: "सुनें (TTS)",
    myTicketsTitle: "मेरी दर्ज शिकायतें",
    confirmFixBtn: "समाधान की पुष्टि करें",
    disputeBtn: "विवाद दर्ज करें / फिर से खोलें",
    disputePlaceholder: "समस्या अभी भी हल क्यों नहीं हुई है?",
  },
};
