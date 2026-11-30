import {
  GoogleGenAI,
  Type,
  type Content,
  type FunctionDeclaration,
} from '@google/genai';
import type {
  CodeLanguage,
  DiagnosticReport,
  EventCategory,
  TaskCategory,
  TaskPriority,
  ToolActionLog,
} from '../src/types/kestrel.ts';
import {
  addEvent,
  addTask,
  deleteEvent,
  deleteTask,
  getWorkspace,
  saveDiagnostic,
  saveSnippet,
  updateTask,
} from './store.ts';

const MODEL = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getTodayIsoDate(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const assistantTools: FunctionDeclaration[] = [
  {
    name: 'create_task',
    description: 'Create a new personal, engineering, repair, or errand task in the user workspace.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Concise action-oriented task title.' },
        notes: { type: Type.STRING, description: 'Optional extra details or checklist context.' },
        priority: {
          type: Type.STRING,
          description: 'Task priority: low, medium, or high.',
        },
        category: {
          type: Type.STRING,
          description: 'Task category: personal, engineering, repair, or errand.',
        },
        dueDate: {
          type: Type.STRING,
          description: 'Due date in YYYY-MM-DD format.',
        },
        dueTime: {
          type: Type.STRING,
          description: 'Optional due time in 24-hour HH:MM format.',
        },
      },
      required: ['title'],
    },
  },
  {
    name: 'update_task_status',
    description: 'Mark an existing task as completed or reopen it, or change its priority.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'The ID of the task (e.g. tsk-1).' },
        completed: { type: Type.BOOLEAN, description: 'Whether the task is completed.' },
        priority: { type: Type.STRING, description: 'Updated priority: low, medium, or high.' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'delete_task',
    description: 'Delete a task by its ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        taskId: { type: Type.STRING, description: 'The ID of the task to remove.' },
      },
      required: ['taskId'],
    },
  },
  {
    name: 'create_schedule_event',
    description: 'Schedule a calendar time block or meeting on a specific date.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Event title.' },
        date: { type: Type.STRING, description: 'Date in YYYY-MM-DD format.' },
        startTime: { type: Type.STRING, description: 'Start time in 24-hour HH:MM format.' },
        endTime: { type: Type.STRING, description: 'End time in 24-hour HH:MM format.' },
        category: {
          type: Type.STRING,
          description: 'Event category: focus, meeting, repair, or personal.',
        },
        location: { type: Type.STRING, description: 'Optional room, video link label, or place.' },
        notes: { type: Type.STRING, description: 'Optional event notes.' },
      },
      required: ['title', 'date', 'startTime', 'endTime'],
    },
  },
  {
    name: 'delete_schedule_event',
    description: 'Remove an event from the schedule by ID.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        eventId: { type: Type.STRING, description: 'The ID of the event to delete.' },
      },
      required: ['eventId'],
    },
  },
  {
    name: 'save_code_snippet',
    description: 'Save a generated code snippet directly into the user Code Studio library.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        title: { type: Type.STRING, description: 'Descriptive snippet name.' },
        language: {
          type: Type.STRING,
          description: 'One of: typescript, javascript, python, html, sql, bash.',
        },
        code: { type: Type.STRING, description: 'Full clean source code.' },
        explanation: { type: Type.STRING, description: 'Brief explanation of what the code does.' },
      },
      required: ['title', 'language', 'code'],
    },
  },
];

function executeToolCall(
  name: string,
  args: Record<string, unknown>
): { result: Record<string, unknown>; log: ToolActionLog } {
  try {
    if (name === 'create_task') {
      const task = addTask({
        title: String(args.title || 'Untitled Task'),
        notes: args.notes ? String(args.notes) : undefined,
        priority: (['low', 'medium', 'high'].includes(String(args.priority))
          ? String(args.priority)
          : 'medium') as TaskPriority,
        category: (['personal', 'engineering', 'repair', 'errand'].includes(String(args.category))
          ? String(args.category)
          : 'personal') as TaskCategory,
        dueDate: args.dueDate ? String(args.dueDate) : undefined,
        dueTime: args.dueTime ? String(args.dueTime) : undefined,
      });
      return {
        result: { success: true, task },
        log: {
          toolName: 'Task Added',
          summary: `${task.title} (${task.priority} · due ${task.dueDate})`,
          status: 'applied',
        },
      };
    }

    if (name === 'update_task_status') {
      const taskId = String(args.taskId || '');
      const patch: { completed?: boolean; priority?: TaskPriority } = {};
      if (typeof args.completed === 'boolean') patch.completed = args.completed;
      if (args.priority && ['low', 'medium', 'high'].includes(String(args.priority))) {
        patch.priority = String(args.priority) as TaskPriority;
      }
      const updated = updateTask(taskId, patch);
      if (!updated) {
        return {
          result: { success: false, error: `Task ${taskId} not found.` },
          log: { toolName: 'Task Update', summary: `Task ${taskId} not found`, status: 'error' },
        };
      }
      return {
        result: { success: true, task: updated },
        log: {
          toolName: updated.completed ? 'Task Completed' : 'Task Updated',
          summary: updated.title,
          status: 'applied',
        },
      };
    }

    if (name === 'delete_task') {
      const ok = deleteTask(String(args.taskId || ''));
      return {
        result: { success: ok },
        log: {
          toolName: 'Task Removed',
          summary: ok ? `Removed task ${args.taskId}` : `Task ${args.taskId} not found`,
          status: ok ? 'applied' : 'error',
        },
      };
    }

    if (name === 'create_schedule_event') {
      const evt = addEvent({
        title: String(args.title || 'Scheduled Block'),
        date: args.date ? String(args.date) : getTodayIsoDate(),
        startTime: String(args.startTime || '09:00'),
        endTime: String(args.endTime || '10:00'),
        category: (['focus', 'meeting', 'repair', 'personal'].includes(String(args.category))
          ? String(args.category)
          : 'focus') as EventCategory,
        location: args.location ? String(args.location) : undefined,
        notes: args.notes ? String(args.notes) : undefined,
      });
      return {
        result: { success: true, event: evt },
        log: {
          toolName: 'Event Scheduled',
          summary: `${evt.title} · ${evt.date} ${evt.startTime}–${evt.endTime}`,
          status: 'applied',
        },
      };
    }

    if (name === 'delete_schedule_event') {
      const ok = deleteEvent(String(args.eventId || ''));
      return {
        result: { success: ok },
        log: {
          toolName: 'Event Removed',
          summary: ok ? `Removed event ${args.eventId}` : `Event ${args.eventId} not found`,
          status: ok ? 'applied' : 'error',
        },
      };
    }

    if (name === 'save_code_snippet') {
      const langRaw = String(args.language || 'typescript').toLowerCase();
      const language = (['typescript', 'javascript', 'python', 'html', 'sql', 'bash'].includes(
        langRaw
      )
        ? langRaw
        : 'typescript') as CodeLanguage;
      const snippet = saveSnippet({
        title: String(args.title || 'Generated Snippet'),
        language,
        code: String(args.code || ''),
        explanation: args.explanation ? String(args.explanation) : undefined,
      });
      return {
        result: { success: true, snippet: { id: snippet.id, title: snippet.title, language } },
        log: {
          toolName: 'Code Saved',
          summary: `${snippet.title} (${snippet.language})`,
          status: 'applied',
        },
      };
    }

    return {
      result: { success: false, error: `Unknown tool: ${name}` },
      log: { toolName: name, summary: 'Unsupported action', status: 'error' },
    };
  } catch (err) {
    return {
      result: { success: false, error: err instanceof Error ? err.message : 'Execution failed' },
      log: { toolName: name, summary: 'Execution failed', status: 'error' },
    };
  }
}

export async function chatWithKestrel(params: {
  message: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}): Promise<{ reply: string; toolActions: ToolActionLog[] }> {
  const ai = getAiClient();
  const workspace = getWorkspace();
  const today = getTodayIsoDate();

  const workspaceSummary = {
    todayDate: today,
    currentLocalTime: new Date().toLocaleTimeString('en-US', { hour12: false }),
    tasks: workspace.tasks.map((t) => ({
      id: t.id,
      title: t.title,
      priority: t.priority,
      category: t.category,
      dueDate: t.dueDate,
      dueTime: t.dueTime,
      completed: t.completed,
    })),
    scheduleEvents: workspace.events.map((e) => ({
      id: e.id,
      title: e.title,
      date: e.date,
      startTime: e.startTime,
      endTime: e.endTime,
      category: e.category,
      location: e.location,
    })),
    savedSnippets: workspace.snippets.map((s) => ({
      id: s.id,
      title: s.title,
      language: s.language,
    })),
    recentDiagnostics: workspace.diagnostics.slice(0, 3).map((d) => ({
      id: d.id,
      objectIdentified: d.objectIdentified,
      issueDetected: d.issueDetected,
      severity: d.severity,
    })),
  };

  const systemInstruction = `You are Kestrel, a calm, capable, executive-grade personal operations and engineering assistant.
You help the user manage personal tasks, schedule time blocks, write clean production code, and follow up on physical repairs diagnosed through their camera.
Current date: ${today}.
Here is the live state of the user's workspace:
${JSON.stringify(workspaceSummary, null, 2)}

Guidelines:
- Be concise, direct, and genuinely helpful—no theatrical sci-fi clichés or fluff.
- When the user asks to add, complete, or remove tasks, or schedule/remove calendar events, or save code snippets, proactively invoke the provided function tools so changes happen directly in their workspace.
- When writing code in chat, format it in fenced markdown code blocks with the language tag, and if the user asks to save or create a reusable snippet/script, also call save_code_snippet.
- Check for schedule conflicts before booking an event on the same date/time and mention if there's an overlap.`;

  const contents: Content[] = [
    ...params.history.slice(-10).map((msg) => ({
      role: msg.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: msg.content }],
    })),
    {
      role: 'user',
      parts: [{ text: params.message }],
    },
  ];

  const toolActions: ToolActionLog[] = [];

  let response = await ai.models.generateContent({
    model: MODEL,
    contents,
    config: {
      systemInstruction,
      tools: [{ functionDeclarations: assistantTools }],
    },
  });

  // Up to 3 tool-call roundtrips
  for (let step = 0; step < 3; step++) {
    const calls = response.functionCalls;
    if (!calls || calls.length === 0) break;

    const modelContent = response.candidates?.[0]?.content;
    if (!modelContent) break;
    contents.push(modelContent);

    const responseParts = calls.map((call) => {
      const { result, log } = executeToolCall(
        call.name || '',
        (call.args || {}) as Record<string, unknown>
      );
      toolActions.push(log);
      return {
        functionResponse: {
          id: call.id,
          name: call.name || '',
          response: result,
        },
      };
    });

    contents.push({
      role: 'user',
      parts: responseParts,
    });

    response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: assistantTools }],
      },
    });
  }

  return {
    reply:
      response.text?.trim() ||
      (toolActions.length > 0
        ? 'Completed the requested workspace updates.'
        : 'I processed your request.'),
    toolActions,
  };
}

export async function generateDailyBriefing(): Promise<string> {
  const ai = getAiClient();
  const workspace = getWorkspace();
  const today = getTodayIsoDate();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Create a crisp, practical daily briefing for ${today} based on this workspace state:
Tasks: ${JSON.stringify(workspace.tasks.filter((t) => !t.completed))}
Schedule: ${JSON.stringify(workspace.events.filter((e) => e.date >= today).slice(0, 8))}
Recent camera repair diagnostics: ${JSON.stringify(
      workspace.diagnostics.slice(0, 2).map((d) => ({
        objectIdentified: d.objectIdentified,
        issueDetected: d.issueDetected,
        severity: d.severity,
      }))
    )}`,
    config: {
      systemInstruction:
        'You are Kestrel. Deliver a clear, structured 3-part briefing (Today’s Schedule, Top Priorities, Open Repairs/Next Action) in under 160 words. Keep tone calm, factual, and ready to be read aloud.',
    },
  });

  return response.text?.trim() || 'No briefing data available.';
}

export async function generateCodeWithKestrel(params: {
  prompt: string;
  language: CodeLanguage;
  existingCode?: string;
}): Promise<{
  title: string;
  language: CodeLanguage;
  explanation: string;
  code: string;
}> {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: params.existingCode
      ? `Request: ${params.prompt}\nTarget Language: ${params.language}\n\nExisting Code to modify/fix:\n\`\`\`${params.language}\n${params.existingCode}\n\`\`\``
      : `Write clean, complete, well-structured ${params.language} code for: ${params.prompt}`,
    config: {
      systemInstruction:
        'You are Kestrel Code Studio. Produce production-quality, runnable code with zero placeholders or TODO stubs. For HTML requests, produce a complete self-contained HTML document with inline CSS and JS so it renders cleanly in a sandboxed iframe. For JavaScript requests, include a small runnable example or console.log output at the bottom so the user can test it immediately.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short descriptive title for the snippet.' },
          language: {
            type: Type.STRING,
            description: 'One of: typescript, javascript, python, html, sql, bash.',
          },
          explanation: {
            type: Type.STRING,
            description: 'Concise 1-2 sentence summary of how the code works.',
          },
          code: { type: Type.STRING, description: 'Complete source code.' },
        },
        required: ['title', 'language', 'explanation', 'code'],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as {
    title?: string;
    language?: string;
    explanation?: string;
    code?: string;
  };

  const validLang = (['typescript', 'javascript', 'python', 'html', 'sql', 'bash'].includes(
    String(parsed.language || params.language).toLowerCase()
  )
    ? String(parsed.language || params.language).toLowerCase()
    : params.language) as CodeLanguage;

  return {
    title: parsed.title || 'Generated Code',
    language: validLang,
    explanation: parsed.explanation || '',
    code: parsed.code || '',
  };
}

export async function diagnoseCameraFrame(params: {
  imageBase64: string;
  mimeType: string;
  imageDataUrl: string;
  userPrompt?: string;
}): Promise<DiagnosticReport> {
  const ai = getAiClient();

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: params.mimeType,
            data: params.imageBase64,
          },
        },
        {
          text: params.userPrompt?.trim()
            ? `Inspect this image carefully and help fix the issue described by the user: "${params.userPrompt}". Identify the object/component, pinpoint visible faults, wear, loose connections, error indicators, or alignment issues, and provide clear step-by-step repair instructions.`
            : 'Inspect this camera frame carefully. Identify the physical object, device, circuit, plumbing, bicycle/automotive part, or workspace setup shown. Detect any visible problem, damage, wear, misalignment, mess, or troubleshooting opportunity, and provide clear, practical, safe step-by-step fix instructions.',
        },
      ],
    },
    config: {
      systemInstruction:
        'You are Kestrel Visual Diagnostics, an expert hardware, household, mechanical, and electronics technician. Be accurate and honest about what is visible in the frame—do not invent faults if the object looks healthy, and clearly state what visual evidence you see. Always prioritize electrical/mechanical safety warnings.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          objectIdentified: {
            type: Type.STRING,
            description: 'Clear name of the device, component, or item seen in the camera frame.',
          },
          issueDetected: {
            type: Type.STRING,
            description: 'Concise diagnosis of the problem or condition observed.',
          },
          severity: {
            type: Type.STRING,
            description: 'Severity level: low, medium, or high.',
          },
          confidenceSummary: {
            type: Type.STRING,
            description: 'What specific visual details in the frame support this diagnosis.',
          },
          safetyWarnings: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Important precautions (e.g. unplug power, wear gloves, shut off valve).',
          },
          toolsAndParts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Tools or replacement parts needed to complete the fix.',
          },
          fixSteps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                stepNumber: { type: Type.INTEGER },
                title: { type: Type.STRING },
                instruction: { type: Type.STRING },
                estimatedMinutes: { type: Type.INTEGER },
              },
              required: ['stepNumber', 'title', 'instruction', 'estimatedMinutes'],
            },
          },
          suggestedFollowUpTask: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              priority: { type: Type.STRING },
            },
            required: ['title', 'priority'],
          },
        },
        required: [
          'objectIdentified',
          'issueDetected',
          'severity',
          'confidenceSummary',
          'safetyWarnings',
          'toolsAndParts',
          'fixSteps',
          'suggestedFollowUpTask',
        ],
      },
    },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim()) as Omit<
    DiagnosticReport,
    'id' | 'capturedAt' | 'imageDataUrl' | 'prompt'
  >;

  const report: DiagnosticReport = {
    id: `diag-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    capturedAt: new Date().toISOString(),
    prompt: params.userPrompt?.trim() || undefined,
    imageDataUrl: params.imageDataUrl,
    objectIdentified: parsed.objectIdentified || 'Inspected Item',
    issueDetected: parsed.issueDetected || 'Inspection completed',
    severity: (['low', 'medium', 'high'].includes(String(parsed.severity))
      ? parsed.severity
      : 'medium') as 'low' | 'medium' | 'high',
    confidenceSummary: parsed.confidenceSummary || '',
    safetyWarnings: Array.isArray(parsed.safetyWarnings) ? parsed.safetyWarnings : [],
    toolsAndParts: Array.isArray(parsed.toolsAndParts) ? parsed.toolsAndParts : [],
    fixSteps: Array.isArray(parsed.fixSteps)
      ? parsed.fixSteps.map((s, idx) => ({
          stepNumber: s.stepNumber || idx + 1,
          title: s.title,
          instruction: s.instruction,
          estimatedMinutes: s.estimatedMinutes || 5,
          completed: false,
        }))
      : [],
    suggestedFollowUpTask: {
      title: parsed.suggestedFollowUpTask?.title || `Fix ${parsed.objectIdentified || 'item'}`,
      priority: (['low', 'medium', 'high'].includes(
        String(parsed.suggestedFollowUpTask?.priority)
      )
        ? parsed.suggestedFollowUpTask.priority
        : 'medium') as TaskPriority,
    },
  };

  return saveDiagnostic(report);
}
