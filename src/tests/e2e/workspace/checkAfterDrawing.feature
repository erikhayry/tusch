Feature: The AI checks the image it drew

  @REQ-881-1
  Scenario: A miss shows in a check beside the panel
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-miss" and press "Next" and then "Draw"
    Then panel 1 is drawn, and a "One thing is off" box lists what matches and what is off, with focus on "Keep it"

  @REQ-881-2
  Scenario: Redraw with that fixed asks for the fix
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-miss" and press "Next" and then "Draw"
    And I press "Redraw with that fixed" in the "One thing is off" box
    Then panel 1 is drawn again from its image, with the fix as the instruction
    And no check shows

  @REQ-881-3
  Scenario: Keep it closes the check and keeps the image
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-miss" and press "Next" and then "Draw"
    And I press "Keep it" in the "One thing is off" box
    Then no check shows, focus is on "Redraw", and the image is the one that was drawn

  @REQ-881-4
  Scenario: With nothing off, Approve marks the image approved
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-review" and press "Next" and then "Draw"
    Then panel 1 is drawn, and a "Looks right" box lists what matches and nothing off, with focus on "Approve"
    When I press "Approve" in the "Looks right" box
    Then no check shows, and panel 1's image is saved as approved

  @REQ-881-5
  Scenario: A check that fails shows nothing
    Given I made a comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-miss" and press "Next" and then "Draw" while the check can't be reached
    Then panel 1 is drawn, the check was asked for once, and neither a check nor an error shows

  @REQ-881-6
  Scenario: With "Check after drawing" off, nothing is checked
    Given I made a comic from the article "https://example.com/article"
    And I switched off "Check after drawing" in Settings, opened over the comic
    When I open Draw on panel 1, write "mock-miss" and press "Next" and then "Draw"
    Then panel 1 is drawn, and the AI never checked it
