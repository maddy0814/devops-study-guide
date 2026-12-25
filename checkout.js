// Each decision unlocks the next piece of evidence in a fictional checkout release.
const checkoutProject = [
  {
    title: "Review the change in Git", day: 3,
    evidence: "Ticket ORD-42 · Charge delivery once per order\nBranch fix/delivery · commit c42\nTest with two items: charged ₹80, expected ₹40",
    ask: "A teammate wants to merge now because the one-item test passes. What do you do?",
    choices: [
      ["Merge and watch revenue.", "The second test already demonstrates an overcharge. Revenue could rise while customers are being harmed."],
      ["Keep the review open. Fix the calculation and run both tests.", "The corrected commit c43 charges ₹40 in both cases. The reviewer approves it. Keep the two-item test for future changes."],
      ["Change the expected fee to ₹80.", "That hides the defect. The ticket states that the fee is per order."]
    ], correct: 1
  },
  {
    title: "Build a traceable package", day: 4,
    evidence: "Pipeline 108 · source c43 · tests passed\nPipeline 109 · source c44 · tests running\nThe branch now points at c44.",
    ask: "Which source belongs in the Docker image for this release?",
    choices: [
      ["Use the tested workspace from run 108 and record the resulting image digest.", "The pipeline publishes checkout version 43. Its digest, a fingerprint of the image, is recorded against commit c43. The test environment runs that exact image."],
      ["Check out the newest branch tip.", "That would pick c44. Run 108 provides no test evidence for c44."],
      ["Rebuild from a developer laptop after approval.", "Local edits or different dependencies can change the package. Promote the image that passed testing."]
    ], correct: 0
  },
  {
    title: "Check the Docker image", day: 5,
    evidence: "Image 43 · starts as user app\nProcess listening on 0.0.0.0:8080\nGET /ready on port 8080 → 200\nOrder test → one delivery charge",
    ask: "What should the release job pass to production?",
    choices: [
      ["A new build tagged latest.", "A fresh build changes the object under test. A moving tag can point at a different image tomorrow."],
      ["The running test container, including local files.", "Runtime files may contain temporary test data. Start fresh containers from the verified image."],
      ["The tested image digest and its expected port 8080.", "The digest pins the version and the port tells the deployment team how to reach it. Keep the previous digest for recovery."]
    ], correct: 2
  },
  {
    title: "Review the Azure infrastructure plan", day: 9,
    evidence: "Terraform plan · production\n+ add one monitoring rule\n-/+ replace orders database\nThe ticket allows only an alert change.",
    ask: "What should happen before any infrastructure change?",
    choices: [
      ["Stop and inspect the database mapping and environment with the owner.", "A mistaken resource address caused the replacement. The team corrects the mapping, reviews a fresh plan showing only the alert and applies that reviewed change."],
      ["Approve because a replacement creates a database too.", "A replacement can lose existing orders. A database with the same name is no guarantee of preserved data."],
      ["Remove the shared state file.", "That discards Terraform’s link to existing resources and can make the next plan more dangerous."]
    ], correct: 0
  },
  {
    title: "Check the running app’s identity", day: 6,
    evidence: "Azure Kubernetes Service · staging\nRelease job → registry: success\nCheckout pod → Key Vault: 403, secret read denied\nAudit caller: checkout-staging · vault network check passed",
    ask: "Which identity should you investigate?",
    choices: [
      ["The engineer who approved the rollout.", "The audit record identifies the workload as the caller."],
      ["The release job that downloaded the image.", "The job already completed its task. The app requests the secret at runtime."],
      ["The checkout workload. Check its binding and permission to read the required secret.", "The team corrects a missing read assignment at the intended scope. The application retrieves its setting and passes the test without printing the secret."]
    ], correct: 2
  },
  {
    title: "Route test traffic in Kubernetes", day: 11,
    evidence: "Pod label app=checkout · Ready\nService selector app=checkout · ready endpoint present\nService port 80 → targetPort 80\nContainer listens on 8080 · test request refused",
    ask: "What change will connect the Service to the app?",
    choices: [
      ["Scale from two pods to ten.", "Every copy still listens on 8080. More copies do not correct the destination."],
      ["Keep port 80 for callers and set targetPort to 8080. Test through the Service.", "Requests now reach the app. A two-item test order in staging shows one delivery fee. The team approves a small production rollout."],
      ["Remove the readiness check.", "The endpoint is already ready. Removing the check can send traffic to unprepared copies."]
    ], correct: 1
  },
  {
    title: "Decide whether to expand the rollout", day: 13,
    evidence: "Production trial · first 10 minutes\nVersion 42 · 4 errors / 4,000 orders\nVersion 43 · 20 errors / 500 orders\nStop rule: errors above 1% · database unchanged",
    ask: "What do you tell the incident lead?",
    choices: [
      ["Stop expansion. Version 43 failed on 4% of orders. Restore traffic to compatible version 42.", "The baseline is 0.1%. The new version exceeds the stop rule. The lead restores traffic and pauses affected purchases if needed to prevent repeat charges. Keep the failed request references."],
      ["Continue because the combined error rate is below 1%.", "Blending both versions hides the failing trial. Compare each version separately."],
      ["Retry every failed payment automatically.", "Some payments may have already completed. Check the original payment references before any retry."]
    ], correct: 0
  },
  {
    title: "Prove recovery and close the loop", day: 15,
    evidence: "Version 42 restored · error rate back to 0.1%\nVersion 42 still has the original delivery fee defect\n20 uncertain order outcomes · payment references available",
    ask: "Is the incident finished?",
    choices: [
      ["Yes. The error alarm cleared.", "The old version can still overcharge. An error-rate chart cannot detect an incorrect total."],
      ["Contain the fee defect, reconcile orders and retest the corrected release.", "The team pauses affected checkouts, compares payments with orders and arranges corrections. A revised build passes single-item, multi-item and retry tests. A limited rollout confirms correct totals and normal errors before full release."],
      ["Delete incomplete orders before retrying.", "That removes evidence needed for reconciliation. Match each payment to an order and resolve uncertain outcomes first."]
    ], correct: 1
  }
];
