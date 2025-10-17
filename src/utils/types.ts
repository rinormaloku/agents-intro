import OpenAI from 'openai';

// Message type alias
export type Message = OpenAI.Chat.Completions.ChatCompletionMessageParam;

// Database types
export interface Conversation {
  id: string;
  createdAt: string;
  updatedAt: string;
  messages: Message[];
}

export interface Database {
  conversations: Conversation[];
  currentConversationId: string | null;
}

// MCP types
export interface McpServerConfig {
  name: string;
  description: string;
  command: string;
  args: string[];
  enabled: boolean;
}

// Agent configuration types
export interface AgentConfig {
  systemPrompt: string;
  tools: string[];
  mcpServers: McpServerConfig[];
}
