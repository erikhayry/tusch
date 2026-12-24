Feature: Buttons that use the AI

  A button that sends something to the AI has a sparkle and the AI's own colour, so I know before
  I press it. A screen reader hears its name as before, then "Uses AI" (#1027).

  @REQ-1027-1
  Scenario: The editor's buttons say when they use the AI
    Given I made a comic from the article "https://example.com/article"
    When I open its first panel
    Then "Draw" and "Suggest" are marked as using the AI
    And "Upload" and the bottom bar's "Add panel" are not

  @REQ-1027-2
  Scenario: Create comic says whether the AI makes it
    Given I have saved a key and models
    When I open New comic
    Then "Create comic" is marked as using the AI
    But for "Write it yourself" it is not

  @REQ-1027-3
  Scenario: The AI's own steps are marked too
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "At night" and press "Next"
    Then "Draw" says what the AI will draw, and that it uses the AI

  @REQ-1027-4
  Scenario: The mark is in my language
    Given I made a comic from the article "https://example.com/article"
    When I read its first panel in Swedish
    Then "Rita" is described as "Använder AI"
