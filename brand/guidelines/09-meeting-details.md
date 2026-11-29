---
title: Meeting details
section: Product
---
{{asset screens/meeting-fa}}

- **Start meeting** is the organizer's primary action. When calls aren't available yet, it's disabled with a reason; it never leads to a dead end.
- **The link** comes with Copy, and Copy confirms in a toast.
- **People.** Everyone in the meeting, with their role and your own.
- **Before you act.** Rotating the link and cancelling say what will happen before you do them.

{{asset screens/cancel-fa}}

Cancelling asks in a dialog that names the meeting and who it affects, in the interface's own language. The title keeps the exact sentence the tests look for, «از لغو این جلسه مطمئن هستید؟». The tests accept a native `confirm` today, so moving to this dialog means updating them.
