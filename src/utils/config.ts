import OpenAI from 'openai';
import { AgentConfig } from './types';
import { builtInToolDefinitions } from './tools';
import { getMcpClients } from './mcp';

// Load agent configuration from YAML file
export function loadAgentConfig(): AgentConfig {
  try {
    // Import the agent.yaml file
    const agentConfig = require('../../agent.yaml');
    console.log(`Loaded agent configuration with ${agentConfig.mcpServers?.length || 0} MCP servers`);
    return agentConfig as AgentConfig;
  } catch (error) {
    console.warn('Failed to load agent.yaml, using default configuration:', error);
    // Return default configuration if file doesn't exist
    return {
      systemPrompt: 'You are a helpful assistant.',
      tools: [],
      mcpServers: []
    };
  }
}

// Get enabled built-in tools based on agent configuration
export function getEnabledBuiltInTools(config: AgentConfig): OpenAI.Chat.Completions.ChatCompletionTool[] {
  const enabledTools: OpenAI.Chat.Completions.ChatCompletionTool[] = [];

  // Add tools specified in agent.yaml
  for (const toolName of config.tools || []) {
    if (builtInToolDefinitions[toolName]) {
      enabledTools.push(builtInToolDefinitions[toolName]);
    } else {
      console.warn(`Warning: Tool '${toolName}' specified in agent.yaml is not defined`);
    }
  }

  // Automatically add list_mcp_servers if there are MCP servers configured
  const hasMcpServers = (config.mcpServers || []).some(s => s.enabled);
  if (hasMcpServers && !enabledTools.find(t => (t as any).function.name === 'list_mcp_servers')) {
    const listMcpServersTool = builtInToolDefinitions.list_mcp_servers;
    if (listMcpServersTool) {
      enabledTools.push(listMcpServersTool);
    }
  }

  return enabledTools;
}

// Built-in tool for listing MCP servers
export const listMcpServersTool: OpenAI.Chat.Completions.ChatCompletionTool = {
  type: 'function',
  function: {
    name: 'list_mcp_servers',
    description: 'List all connected MCP servers and their available tools',
    parameters: {
      type: 'object',
      properties: {},
    },
  },
};

// Add this to the built-in tools
export function executeListMcpServers(): string {
  const mcpClients = getMcpClients();
  const serverInfo = mcpClients.map(client => ({
    name: client.config.name,
    description: client.config.description,
    enabled: client.config.enabled,
    toolCount: client.tools.length,
    tools: client.tools.map(t => (t as any).function.name)
  }));
  return JSON.stringify({
    totalServers: mcpClients.length,
    servers: serverInfo
  }, null, 2);
}
