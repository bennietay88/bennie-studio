/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { supabase } from "../lib/supabase";

/** Sends the fixed transactional-provider self-test to the signed-in user's email. */
export const emailService = {
  async sendTestEmail() {
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch("/api/send-email/test", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${session?.access_token || ""}`,
      },
      body: "{}",
    });

    if (!response.ok) {
      let message = "Email could not be sent. Please try again.";
      try {
        const body = await response.json();
        message = body.message || body.error || message;
      } catch {
        // Keep provider and proxy details out of the user-facing error.
      }
      throw new Error(message);
    }

    return response.json();
  },
};
