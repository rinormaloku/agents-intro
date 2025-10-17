import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import OpenAI from 'openai';
import { McpServerConfig } from './types';

export interface McpClientInfo {
  config: McpServerConfig;
  client: Client;
  tools: OpenAI.Chat.Completions.ChatCompletionTool[];
}

// MCP Client storage
let mcpClients: McpClientInfo[] = [];
let mcpTools: OpenAI.Chat.Completions.ChatCompletionTool[] = [];

// Initialize a single MCP client
async function initializeSingleMcpClient(serverConfig: McpServerConfig): Promise<McpClientInfo | null> {
  try {
    console.log(`Connecting to ${serverConfig.name} (${serverConfig.description})...`);

    const client = new Client({
      name: 'agents-intro-client',
      version: '1.0.0'
    });

    // Connect to MCP server using stdio transport
    const transport = new StdioClientTransport({
      command: serverConfig.command,
      args: serverConfig.args,
      env: process.env as Record<string, string>,
    });

    await client.connect(transport);
    console.log(`✓ Connected to ${serverConfig.name}`);

    // Get available tools from MCP server
    const toolsList = await client.listTools();
    console.log(`  Found ${toolsList.tools.length} tools:`,
      toolsList.tools.map((t: any) => t.name).join(', '));

    // Convert MCP tools to OpenAI tool format with server prefix
    const tools = toolsList.tools.map((tool: any) => ({
      type: 'function' as const,
      function: {
        name: `${serverConfig.name}_${tool.name}`,
        description: `[${serverConfig.name}] ${tool.description || ''}`,
        parameters: tool.inputSchema || { type: 'object', properties: {} }
      }
    }));

    return { config: serverConfig, client, tools };
  } catch (error) {
    console.warn(`✗ Failed to initialize ${serverConfig.name}:`, error);
    return null;
  }
}

// Initialize MCP clients from configuration
export async function initializeMcpClients(mcpServerConfigs: McpServerConfig[]): Promise<void> {
  console.log('Initializing MCP clients...');

  const enabledServers = mcpServerConfigs.filter(server => server.enabled);
  console.log(`Found ${enabledServers.length} enabled MCP servers`);

  // Reset global arrays
  mcpClients = [];
  mcpTools = [];

  // Initialize each enabled MCP server
  for (const serverConfig of enabledServers) {
    const clientInfo = await initializeSingleMcpClient(serverConfig);
    if (clientInfo) {
      mcpClients.push(clientInfo);
      mcpTools.push(...clientInfo.tools);
    }
  }

  console.log(`\n✓ Successfully initialized ${mcpClients.length} MCP clients`);
  console.log(`✓ Total available MCP tools: ${mcpTools.length}`);

  if (mcpTools.length > 0) {
    console.log('\nAvailable MCP tools:');
    mcpTools.forEach(tool => {
      const func = (tool as any).function;
      console.log(`  - ${func.name}: ${func.description}`);
    });
  }
}

// Execute MCP tool call
export async function executeMcpToolCall(toolName: string, args: any): Promise<string> {
  // Parse server name from tool name (format: "serverName_toolName")
  const underscoreIndex = toolName.indexOf('_');
  let serverName: string | null = null;
  let actualToolName: string = toolName;

  if (underscoreIndex > 0) {
    serverName = toolName.substring(0, underscoreIndex);
    actualToolName = toolName.substring(underscoreIndex + 1);
  }

  // Find the appropriate client
  const clientInfo = mcpClients.find(info =>
    serverName ? info.config.name === serverName : true
  );

  if (!clientInfo) {
    return JSON.stringify({
      error: `MCP server not found: ${serverName || 'any'}`,
      availableServers: mcpClients.map(c => c.config.name)
    });
  }

  try {
    console.log(`Executing ${actualToolName || toolName} on ${clientInfo.config.name}...`);

    const result = await clientInfo.client.callTool({
      name: actualToolName || toolName,
      arguments: args
    });

    // Extract text content from the result
    const content = result.content as any[];
    const textContent = content
      .filter((item: any) => item.type === 'text')
      .map((item: any) => item.text)
      .join('\n');

    return textContent || JSON.stringify(result.content);
  } catch (error) {
    return JSON.stringify({
      error: `MCP tool execution failed on ${clientInfo.config.name}: ${error}`
    });
  }
}

// Get all MCP tools
export function getMcpTools(): OpenAI.Chat.Completions.ChatCompletionTool[] {
  return mcpTools;
}

// Get all MCP clients
export function getMcpClients(): McpClientInfo[] {
  return mcpClients;
}

// Close all MCP clients
export async function closeMcpClients(): Promise<void> {
  for (const clientInfo of mcpClients) {
    try {
      await clientInfo.client.close();
    } catch (error) {
      console.warn(`✗ Failed to close ${clientInfo.config.name}:`, error);
    }
  }
}
