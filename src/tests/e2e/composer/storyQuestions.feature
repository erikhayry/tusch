Feature: The AI asks about the story before it writes a comic

  @REQ-884-1
  Scenario: The AI reads the article and asks about the story
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask"
    Then "A few questions first" says what the AI found and asks 2 questions, each with its first answer picked and marked "Recommended", with focus on the first answer
    And the form is out of sight, and no comic is being written yet

  @REQ-884-2
  Scenario: While the article is read the footer says so, and Cancel stops it
    When I ask for a comic from the article "https://example.com/article" while the AI is slow to read
    Then the dialog's footer says "Reading the article" with the time, and what I typed stays in view above it
    When I press "Cancel generation" in the footer
    Then the form is back with what I typed, the reading was stopped and no comic was made

  @REQ-884-3
  Scenario: My answers go into the request that writes the comic
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask"
    And I pick the next answer about the story, "A soldier", and press "Make the outline"
    Then the comic is written with "Whose story is it?" answered "A soldier" and "How does it end?" answered "With the shots"
    And its comic page opens

  @REQ-884-4
  Scenario: Skip questions writes with the recommendations
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask"
    And I pick the next answer about the story, "A soldier", and press "Skip questions"
    Then the comic is written with "Whose story is it?" answered "The marchers" and "How does it end?" answered "With the shots"
    And its comic page opens

  @REQ-884-5
  Scenario: With nothing to ask, the comic is written at once
    When I ask for a comic from the article "https://example.com/article" with the instructions "Keep it short"
    Then its comic page opens
    And the AI read the article once, and the comic was written with no answers

  @REQ-884-6
  Scenario Outline: Leaving the questions goes back to the form
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask"
    And I leave the questions with <way>
    Then the form is back with what I typed and focus on "Create comic", and no comic was made

    Examples:
      | way    |
      | Back   |
      | Escape |

  @REQ-884-7
  Scenario: With "Ask before drawing" off, the comic is written with no questions and no outline
    Given I switched off "Ask before drawing" in Settings
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask mock-outline"
    Then its comic page opens
    And the AI never read the article first

  @REQ-884-8
  Scenario: When the questions fail, the comic is written anyway
    When I ask for a comic from the article "https://example.com/article" while the questions can't be reached
    Then its comic page opens
    And no error shows

  @REQ-884-9
  Scenario Outline: Only a comic from a link is asked about
    When I ask for <comic>
    Then its comic page opens
    And the AI never read the article first

    Examples:
      | comic                                                   |
      | a comic from a story                                    |
      | a quick strip from the article "https://example.com/article" |

  @REQ-1020-3
  Scenario: The questions about the story are answered with the same buttons
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask"
    And I press the answer "A reporter"
    Then it is the one answer picked to its question, with focus on the next question's "With the shots"
    When I press the answer "With what came after"
    Then it is the one answer picked to its question, with focus on "Make the outline"
    And the form is out of sight, and no comic is being written yet
