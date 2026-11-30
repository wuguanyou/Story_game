import { type CompiledStory, type StoryProgress, currentStoryNode, storyChoices } from "../game/StorySystem.js";

interface Presentation {
  speaker?: string;
  scene?: string;
  avatarAssetId?: string;
  backgroundAssetId?: string;
  portraitAssetId?: string;
}

const fields = {
  speaker: "label",
  scene: "label",
  avatarAssetId: "asset",
  backgroundAssetId: "asset",
  portraitAssetId: "asset"
} as const;

function validatePresentation(value: unknown, nodeId: string): Presentation {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`節點 ${nodeId} 的 presentation 必須是物件`);
  }

  const presentation: Presentation = {};
  for (const [key, field] of Object.entries(value)) {
    if (!Object.hasOwn(fields, key)) {
      throw new Error(`節點 ${nodeId} 的 presentation 含未支援欄位：${key}`);
    }
    const name = key as keyof Presentation;
    if (typeof field !== "string" || !field.trim() || field !== field.trim() || /[\r\n]/.test(field)) {
      throw new Error(`節點 ${nodeId} 的 presentation.${name} 必須是無前後空白的單行文字`);
    }
    if (fields[name] === "asset" && !/^[a-z0-9]+(?:[-_][a-z0-9]+)*$/.test(field)) {
      throw new Error(`節點 ${nodeId} 的 presentation.${name} 必須是素材 ID`);
    }
    presentation[name] = field;
  }
  return presentation;
}

// 候選契約的離線檢查。載入器與 HTTP 路由目前不呼叫此模組。
export function createPresentationPreview(story: CompiledStory) {
  const presentations = new Map<string, Presentation>();
  for (const node of story.nodes.values()) {
    if (!Object.hasOwn(node, "presentation")) continue;
    const value = (node as { presentation?: unknown }).presentation;
    const presentation = validatePresentation(value, node.id);
    if (Object.keys(presentation).length > 0) presentations.set(node.id, presentation);
  }

  return (progress: StoryProgress) => {
    const node = currentStoryNode(story, progress);
    const presentation = presentations.get(node.id);
    return {
      id: node.id,
      text: node.text,
      choices: storyChoices(story, progress).map(({ id, label }) => ({ id, label })),
      ...(presentation === undefined ? {} : { presentation: { ...presentation } })
    };
  };
}
