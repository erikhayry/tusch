Feature: An outline to change before the panels are written

  @REQ-885-1
  Scenario: The outline shows after the questions
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask mock-outline"
    And I pick the next answer about the story, "A soldier", and press "Make the outline"
    Then "The outline" shows 3 pages with 2, 1 and 4 panels, with focus on the first line
    And the outline was written from my answers, and no comic is being written yet

  @REQ-885-2
  Scenario: The comic follows the outline I changed
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-outline"
    And I change page 1's line to "They march at dawn." and give it 4 panels
    And I move page 3 up, delete page 3 and add a page "The day after."
    And I press "Write the panels" in the outline
    Then the comic is written from the outline "They march at dawn." with 4 panels, "The shots, and the silence after." with 4 panels and "The day after." with 2 panels
    And its comic page opens
    And the comic has 10 panels on 3 pages of 4, 4 and 2

  @REQ-885-3
  Scenario: Back goes to the questions and keeps the outline's changes
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-ask mock-outline"
    And I pick the next answer about the story, "A soldier", and press "Make the outline"
    And I change page 2's line to "A long wait by the road." and go back
    Then the questions show again with "A soldier" picked
    When I press "Make the outline" again
    Then page 2's line is "A long wait by the road.", and the outline was written once

  @REQ-885-4
  Scenario: With nothing to ask, the outline comes after the reading, and Back goes to the form
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-outline"
    Then "The outline" shows 3 pages with 2, 1 and 4 panels, with focus on the first line
    When I go back from the outline
    Then the form is back with what I typed and focus on "Create comic", and no comic was made

  @REQ-885-5
  Scenario: While the outline is written the footer says so, and Cancel stops it
    When I ask for a comic from the article "https://example.com/article" while the AI is slow to write the outline
    Then the dialog's footer says "Writing the outline" with the time
    When I press "Cancel generation" while the outline is written
    Then the form is back with what I typed and focus on "Create comic", and no comic was made

  @REQ-885-6
  Scenario: When the outline fails, the comic is written anyway
    When I ask for a comic from the article "https://example.com/article" while the outline can't be reached
    Then its comic page opens
    And no error shows

  @REQ-885-7
  Scenario: With "Ask before drawing" off, no outline is made
    Given I switched off "Ask before drawing" in Settings
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-outline"
    Then its comic page opens
    And the AI never read the article first

  @REQ-885-8
  Scenario: An outline with no lines says why and writes nothing
    When I ask for a comic from the article "https://example.com/article" with the instructions "mock-outline"
    And I empty every line and press "Write the panels"
    Then the outline says "Write a line for at least one page." with focus on the first line, and nothing is sent
