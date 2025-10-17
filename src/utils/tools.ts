import OpenAI from 'openai';

// Built-in tool definitions
export const builtInToolDefinitions: Record<string, OpenAI.Chat.Completions.ChatCompletionTool> = {
  get_weather: {
    type: 'function',
    function: {
      name: 'get_weather',
      description: 'Get the current weather for a location',
      parameters: {
        type: 'object',
        properties: {
          location: {
            type: 'string',
            description: 'The city and state, e.g. San Francisco, CA',
          },
          unit: {
            type: 'string',
            enum: ['celsius', 'fahrenheit'],
            description: 'The temperature unit to use',
          },
        },
        required: ['location'],
      },
    },
  },
  calculate: {
    type: 'function',
    function: {
      name: 'calculate',
      description: 'Perform a mathematical calculation',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description: 'The mathematical expression to evaluate, e.g. "2 + 2" or "sqrt(16)"',
          },
        },
        required: ['expression'],
      },
    },
  },
  list_mcp_servers: {
    type: 'function',
    function: {
      name: 'list_mcp_servers',
      description: 'List all connected MCP servers and their available tools',
      parameters: {
        type: 'object',
        properties: {},
      },
    },
  },
};

// Get all built-in tools as an array
export function getBuiltInTools(): OpenAI.Chat.Completions.ChatCompletionTool[] {
  return Object.values(builtInToolDefinitions);
}

// Execute built-in tool calls
export function executeBuiltInTool(toolName: string, args: any): string {
  switch (toolName) {
    case 'get_weather':
      return JSON.stringify({
        location: args.location,
        temperature: 72,
        unit: args.unit || 'fahrenheit',
        conditions: 'sunny',
      });
    case 'calculate':
      try {
        // Simple eval for demo - in production use a safe math parser
        const result = eval(args.expression);
        return JSON.stringify({ result });
      } catch (error) {
        return JSON.stringify({ error: 'Invalid expression' });
      }
    default:
      return JSON.stringify({ error: 'Unknown tool' });
  }
}
