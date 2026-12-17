"use client";

import ReactMarkdown from "react-markdown";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ImageViewer } from "@/features/image-viewer/ImageViewer";
import { ReportMessageButton } from "@/features/report-message/ReportMessageButton";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Aceitar partial para nÃ£o quebrar a tipagem do temp message enquanto nÃ£o ligamos a BD
interface MessageBubbleProps {
  message: { id?: string; role: string; content: string | null };
  imageUrl?: string;
}

export function MessageBubble({ message, imageUrl }: MessageBubbleProps) {
  const isUser = message.role === "user";
  // Só respostas da IA já gravadas na BD (id UUID) podem ser denunciadas
  const canReport = message.role === "assistant" && Boolean(message.id && UUID_REGEX.test(message.id));

  return (
    <div className={`flex w-full ${isUser ? "justify-end" : "justify-start"} mb-6`}>
      <div className={`flex max-w-[85%] sm:max-w-[75%] ${isUser ? "flex-row-reverse" : "flex-row"} gap-3`}>
        
        {/* Avatar */}
        <Avatar className="h-8 w-8 shrink-0 border border-primary/20">
          {isUser ? (
            <AvatarFallback className="bg-primary/20 text-primary text-xs">YOU</AvatarFallback>
          ) : (
            <AvatarFallback className="bg-primary text-primary-foreground font-bold text-xs">AI</AvatarFallback>
          )}
        </Avatar>

        {/* Bubble Content */}
        <div 
          className={`flex flex-col gap-2 rounded-lg px-4 py-3 text-sm shadow-sm ${
            isUser 
              ? "bg-primary text-primary-foreground rounded-tr-none" 
              : "bg-muted text-foreground rounded-tl-none border border-border"
          }`}
        >
          {imageUrl && (
            <div className="mb-1">
              <ImageViewer src={imageUrl} alt="Uploaded image" />
            </div>
          )}

          {message.content && (
            <div className="prose prose-sm dark:prose-invert max-w-none break-words font-sans">
              <ReactMarkdown
                components={{
                  img: ({ src, alt }) =>
                    typeof src === "string" ? (
                      <ImageViewer src={src} alt={alt || "Image"} />
                    ) : null,
                }}
              >
                {message.content}
              </ReactMarkdown>
            </div>
          )}

          {canReport && <ReportMessageButton messageId={message.id as string} />}
        </div>
      </div>
    </div>
  );
}

