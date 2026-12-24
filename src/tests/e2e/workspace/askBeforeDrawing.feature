Feature: The AI asks before it draws

  @REQ-880-1
  Scenario: With nothing to ask, the AI says what it will draw and waits for me
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "At night" and press "Next"
    Then a "Before I draw panel 1" box says what the AI will draw, with focus on "Draw", and nothing is drawn yet
    When I press "Draw" in the "Before I draw" box
    Then the AI read the brief once, and panel 1 is drawn with the instruction "At night"

  @REQ-980-1
  Scenario: Change the brief goes back from what the AI will draw
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "At night" and press "Next"
    And I press "Change the brief" in the "Before I draw" box
    Then the box has my instruction "At night" again with focus on "Next", and nothing is drawn yet

  @REQ-880-2
  Scenario: The AI asks, and Draw sends my answers
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-ask" and press "Next"
    Then a "Before I draw panel 1" box says what the AI will draw and asks 2 questions, each with its first answer picked and marked "Recommended", with focus on the first answer
    When I pick the next answer, "Early morning", and press "Draw"
    Then the image request's instruction has "What time of day is it? Early morning" and "How close is the camera? Close up"
    And panel 1 is drawn, and its scene now ends with "It is early morning, with low light."

  @REQ-880-3
  Scenario: Skip questions draws with the recommendations
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-ask" and press "Next"
    And I pick the next answer, "Early morning", and press "Skip questions"
    Then the image request's instruction has "What time of day is it? As in the scene" and "How close is the camera? Close up"
    And panel 1 is drawn, and its scene is as it was

  @REQ-880-4
  Scenario: Cancel while the AI reads goes back to the brief
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "At night" and press "Next" while the AI is slow to read
    Then the box says "Reading panel 1" with focus on "Cancel"
    When I press "Cancel" in the box
    Then the box has my instruction "At night" again with focus on "Next", and nothing was drawn

  @REQ-880-5
  Scenario: With "Ask before drawing" off, the box draws as before
    Given I made a comic from the article "https://example.com/article"
    And I switched off "Ask before drawing" in Settings, opened over the comic
    When I open Draw on panel 1, write "At night" and press "Draw"
    Then panel 1 is drawn with the instruction "At night", and the AI never read the brief

  @REQ-880-6
  Scenario: When the brief can't be read, the box says so and I can still draw
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "At night" and press "Next" while the questions can't be reached
    Then the "Before I draw panel 1" box says the brief couldn't be read, with focus on "Draw", and nothing is drawn yet
    When I press "Draw" in the "Before I draw" box
    Then panel 1 is drawn with the instruction "At night", and no error shows

  @REQ-1020-1
  Scenario: Pressing an answer picks it and moves on to the next question
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-ask" and press "Next"
    Then each of the 2 questions has 3 buttons to answer with
    When I press the answer "Early morning"
    Then it is the one answer picked to its question, with focus on the next question's "Close up"
    When I press the answer "Wide shot"
    Then it is the one answer picked to its question, with focus on "Draw"
    And no image was asked for

  @REQ-1020-2
  Scenario: An answer can be changed before Draw
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-ask" and press "Next"
    And I press the answer "Early morning"
    And I go back and press the answer "Late evening"
    Then it is the one answer picked to its question, with focus on the next question's "Close up"
    When I press "Draw" in the "Before I draw" box
    Then the image request's instruction has "What time of day is it? Late evening" and "How close is the camera? Close up"
