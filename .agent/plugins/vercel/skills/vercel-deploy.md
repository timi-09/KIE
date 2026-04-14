---
name: vercel-deploy
description: Guidelines for deploying applications to Vercel.
---

# Vercel Deployment

When a user wants to deploy to Vercel, evaluate the best approach based on their local environment:

1. **Vercel CLI (Node.js Required)**
   If the user has Node.js/npm installed, the standard approach is to use the Vercel CLI.
   Command: `npx vercel` (for interactive deployment of the current folder).
   
2. **Web Drag & Drop (No Dependencies)**
   If the user does NOT have Node.js or Git installed, advise them to use the Vercel Web Dashboard drag-and-drop feature for static folders.

3. **Git Integration (Recommended for CI/CD)**
   If the user has Git initialized and pushed to GitHub/GitLab, deploying via the Vercel dashboard by importing the repository is the industry standard.

Always prioritize the most friction-free method for the user based on their current workspace tooling.
