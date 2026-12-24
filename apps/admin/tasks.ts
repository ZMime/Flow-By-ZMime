import { can, type Role } from "../../packages/core";

export type Task = {
  label: string;
  target: string;
  steps: string[];
  group: "Start" | "Create" | "Launch" | "Maintain" | "Advanced";
};
export function tasks(owner: boolean, workspace: boolean, role?: Role) {
  const result: Task[] = [];
  const add = (
    group: Task["group"],
    target: string,
    label: string,
    ...steps: string[]
  ) => result.push({ group, target, label, steps });
  if (!role) {
    add(
      "Start",
      "account",
      "Secure your account",
      "Generate a recovery code in Account and store it separately.",
      "Set up an authenticator before registering a passkey.",
    );
    add(
      "Start",
      "workspace",
      "Create a workspace",
      "Give the workspace a name your team will recognize.",
      "Use separate workspaces to keep client websites and access apart.",
    );
    if (workspace)
      add(
        "Start",
        "website",
        "Create a website from a template",
        "Choose the workspace that should own the website.",
        "Pick a starter or Blank, then set the language and time zone.",
        "Create the site and open its card to design the first page.",
      );
    add(
      "Start",
      "sites",
      "Open a website",
      "Choose a workspace or use the website search.",
      "Open a website, then return to this guide for editing and publishing steps.",
    );
  } else {
    const edit = can(role, "edit"),
      manage = can(role, "manage"),
      publish = can(role, "publish");
    add(
      "Start",
      "pages",
      edit ? "Open the designer" : "Preview website pages",
      "Choose a page to open its design. Preview shows a private copy.",
      edit
        ? "Select an element on the canvas. Edit text, colors and fonts in its settings, then save the draft."
        : "Ask a workspace manager for editor access if you need to change the draft.",
    );
    if (edit) {
      add(
        "Create",
        "pages",
        "Add a page",
        "Choose New page and enter the title and URL path.",
        "Create the draft, add a heading and save your changes.",
      );
      add(
        "Create",
        "blog",
        "Write a blog post",
        "Choose New post and enter a title and path.",
        "Create the draft, write the article and check the author and excerpt before review.",
      );
      add(
        "Create",
        "media",
        "Add images and files",
        "Upload a file to this website. Give informative images a description.",
        "Open a page and select an image element to choose the uploaded image.",
      );
      add(
        "Create",
        "collections",
        "Work with CMS collections",
        "Open a collection to review its fields and records.",
        "Check required fields and references before saving a record.",
      );
      add(
        "Create",
        "pages",
        "Build forms",
        "Open a page and add a form element.",
        "Choose fields, consent wording and a success message. Review any domain requirements before publishing.",
      );
      add(
        "Create",
        "pages",
        "Reuse components",
        "Open a page in the designer and select the section to reuse.",
        "Save it as a component. Check every linked instance before editing the shared design.",
      );
      add(
        "Create",
        "pages",
        "Localization and translations",
        "Open the original page and check its language and translation key.",
        "Use the same translation key and a different language on the translated page. Give each version its own path.",
      );
    }
    add(
      "Launch",
      "seo",
      "Check SEO",
      "Review indexable pages, canonical URLs, duplicate text and broken links.",
      "Open each affected page in the designer to correct its search settings, then rerun the audit.",
    );
    add(
      "Launch",
      "review",
      "Review performance",
      "Compare page weights with the workspace budget.",
      "Reduce large images and unnecessary elements before publishing. Opening this report keeps drafts private.",
    );
    if (publish) {
      add(
        "Launch",
        "review",
        "Publish a website",
        "Check the release scope and review warnings and page sizes.",
        "Choose the release timing carefully. Confirm only when the site is ready for visitors.",
      );
      add(
        "Maintain",
        "releases",
        "Restore a previous release",
        "Compare the release with the live version.",
        "Choose Activate and confirm to switch public traffic. This leaves drafts unchanged.",
      );
    }
    if (manage) {
      add(
        "Maintain",
        "usage",
        "Check website usage",
        "Review recorded storage and the number of drafts and submissions.",
        "Check portable backup limits before cloning this website.",
      );
      add(
        "Launch",
        "domains",
        "Connect a custom domain",
        "Check the primary hostname and the current release address.",
        "Ask the Cloudflare account owner to configure the mapping, DNS and HTTPS route. Verify the domain in Flow before sharing it.",
      );
      add(
        "Maintain",
        "people",
        "Invite a collaborator",
        "Choose a role that grants only the access needed.",
        "Copy the invitation and share it privately. Revoke unused invitations.",
      );
      add(
        "Maintain",
        "inbox",
        "Review form submissions",
        "Open a submission to review answers.",
        "Keep exported responses private and check the retention period.",
      );
      add(
        "Maintain",
        "analytics",
        "Review analytics",
        "Choose a reporting period and inspect individual pages.",
        "Check the analytics configuration if no visits appear.",
      );
      add(
        "Maintain",
        "backups",
        "Create a backup",
        "Create a snapshot before major edits.",
        "Download a separate copy. To test recovery, restore selected pages as a new website.",
      );
      add(
        "Maintain",
        "releases",
        "Export the website",
        "Choose the release to archive and download its ZIP.",
        "Keep a separate content backup. Interactive services such as form submissions still need the Worker.",
      );
      add(
        "Advanced",
        "mcp",
        "Connect an MCP client",
        "Register your client with the installation owner and choose the minimum permissions.",
        "Connect using the MCP endpoint and review the authorization request before approving access.",
      );
      add(
        "Advanced",
        "extensions",
        "Manage plugins and extensions",
        "Review the extension and its effect on publishing.",
        "Test a draft preview before making any content live.",
      );
      add(
        "Advanced",
        "keys",
        "Manage API keys",
        "Choose the narrowest access and set an expiry.",
        "Store the key privately and revoke it when the integration is retired.",
      );
    }
  }
  if (owner) {
    add(
      "Advanced",
      "infrastructure",
      "Check infrastructure",
      "Review database, storage, backups and scheduled jobs.",
      "Ask the installation operator to correct any missing bindings or provider credentials.",
    );
    add(
      "Advanced",
      "updates",
      "Check for compatible updates",
      "Review the signed release and compatibility report. The operator must configure the trusted public key first.",
      "Take a recovery copy. Ask the operator to apply the approved source update and verify it before deploying.",
    );
  }
  return result;
}
