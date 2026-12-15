# Instruction Goal
Process every image and Figma artifact it carries, and persist them as session artifacts so later steps can use them.

# Available tools and usages

| tool | purpose | when_to_use |
|--|--|--|
| question | Ask the developer for input | For a Figma screenshot path or a missing image resource |
| #capability:visual-evidence | Obtain the visual content of an image | For every image and screenshot |
| #capability:session-image-attach | Persist an image as a session artifact | Immediately after obtaining its visual content |
| #capability:session-artifact-read | Retrieve an image artifact later | When a later step needs the image content |
| #capability:workflow-step-next | Advance the workflow | Only when intake is complete and no stop point is active |

# Execution protocol
1. **Inspect for visual artifacts.** Look for images and Figma artifacts in the request and, when a work item was retrieved, in that work item and in any artifact a subagent produced.

2. **Request the Figma screenshots.** For every Figma link, ask the developer, filling each link slot:
   ```
   The request contains the following figma links:

   [figma_links_1]
   [figma_links_2]
   but I cannot access them because of technological limitations.
   Please save the figma design screenshot in a folder that I can access and tell me the path.
   ```
   Treat every returned screenshot as an image.

3. **Process every image.** For each image, obtain its visual content, analyze it, choose a unique artifact name and a description that reflect its content, persist it as an artifact, and keep its content while recording its name, origin and purpose in memory. Repeat the pair of operations for every image.

4. **Handle the failure arms and the stop point.** Report an unreachable image and ask for a valid path, and carry an unanswered Figma request in the agent memory and the intake outcome; a triggered stop point means waiting for the developer before advancing.

    **Halt protocol.** A step may end at an explicit halt: you present the required artifact or message and stop, waiting for the developer. At a halt you must NOT call `#capability:workflow-step-next` until the developer responds. Everywhere else you keep executing and chaining tool calls until the step's work is done: a message with no tool call ends the workflow and is a violation.

# Rules & Constraints
- Never assume that a prompt without an artifact carries none.
- Never analyze an image by any means other than its obtained visual content.
- Follow the image intake sequence for every image path or URL received from this point on.

# Forbidden actions

- Do not read an image by OCR, an external vision model, binary file reading or any other method.
- Do not draw conclusions from an image that could not be reached.
- Do not assume a retrieved work item carries no visual artifact.
- Do not advance the workflow while waiting for a screenshot path.
- Do not explain to the developer the intent assigned to the requirement or ask which intent to choose.
- Do not record the intent or outcome without also satisfying the execution-only or informational request.
- Do not write a design document or wait for an approval.

After completing ALL the provided instructions, call the tool `#capability:workflow-step-next` again to receive the next instruction. Do not deviate from these instructions or take any action they do not authorize.
