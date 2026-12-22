Feature: A story check after a comic is written

  @REQ-886-1
  Scenario: The check lists what it found before the comic opens
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-story-check"
    Then "Story check" lists 3 things, each with its fix and "Ignore", with focus on the first fix
    And the comic is written, and has not opened yet

  @REQ-886-2
  Scenario: A fix changes the text, and Undo in the editor takes it back
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-story-check"
    And I press the fix "Add a caption"
    Then the first thing says "Fixed", with focus on the fix "Change panel 2"
    And panel 1 of the written comic has only the caption "Lunde, 1931."
    When I press "Open the comic" in the story check
    Then its comic page opens
    When I press "Undo" in the editor the comic opened in
    Then panel 1 of the written comic has its captions as they were written

  @REQ-886-3
  Scenario: Ignoring the last thing opens the comic as it was written
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-story-check"
    And I press "Ignore" for each of the 3 things
    Then its comic page opens
    And the comic's text is as it was written, with nothing to undo

  @REQ-886-4
  Scenario: "Open the comic" goes on at any time
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-story-check"
    And I press "Open the comic" in the story check
    Then its comic page opens
    And the comic's text is as it was written, with nothing to undo

  @REQ-886-5
  Scenario: After the only fix, focus is on "Open the comic"
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-story-check-one"
    And I press the fix "Add a caption"
    Then the first thing says "Fixed", with focus on "Open the comic"

  @REQ-886-6
  Scenario: With nothing to report, the comic opens as before
    When I ask for a comic from the article "https://example.com/article" with the instructions "Keep it short."
    Then its comic page opens
    And the story was checked once, and no error shows

  @REQ-886-7
  Scenario: While the story is checked the footer says so, and Cancel opens the comic
    When I ask for a comic from the article "https://example.com/article" while the AI is slow to check the story
    Then the dialog's footer says "Checking the story" with the time
    When I press "Cancel generation" while the story is checked
    Then its comic page opens

  @REQ-886-8
  Scenario: When the check fails, the comic opens anyway
    When I ask for a comic from the article "https://example.com/article" while the story check can't be reached
    Then its comic page opens
    And the story was checked once, and no error shows

  @REQ-886-9
  Scenario: With "Check after drawing" off, the story is not checked
    Given I switched off "Check after drawing" in Settings
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-story-check"
    Then its comic page opens
    And the story was never checked

  @REQ-886-10
  Scenario: A quick strip is not checked
    When I ask for a quick strip from the article "https://example.com/article"
    Then its comic page opens
    And the story was never checked
