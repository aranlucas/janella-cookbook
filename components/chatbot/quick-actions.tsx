import { Clock, Leaf, ShoppingCart, ChefHat, Utensils } from "lucide-react";

export interface QuickAction {
  readonly id: string;
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly prompt: string;
}

export const quickActions: readonly QuickAction[] = [
  {
    id: "quick-dinner",
    icon: <Clock className="size-4" />,
    label: "Quick dinner",
    prompt: "What's a quick dinner I can make in under 30 minutes?",
  },
  {
    id: "healthy",
    icon: <Leaf className="size-4" />,
    label: "Healthy meal",
    prompt: "Suggest a healthy and nutritious meal for tonight",
  },
  {
    id: "shopping",
    icon: <ShoppingCart className="size-4" />,
    label: "Shopping list",
    prompt: "Help me create a shopping list for the week",
  },
  {
    id: "technique",
    icon: <ChefHat className="size-4" />,
    label: "Cooking tip",
    prompt: "Share a professional cooking technique I should learn",
  },
  {
    id: "leftovers",
    icon: <Utensils className="size-4" />,
    label: "Use leftovers",
    prompt: "What can I make with common leftover ingredients?",
  },
];
