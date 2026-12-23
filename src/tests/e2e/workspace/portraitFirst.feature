Feature: A Pages comic draws the portrait first

  @REQ-882-1
  Scenario: Redraw draws the portrait alone, and it waits for approval
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "A rainy night" and press "Next" and then "Draw"
    Then only panel 1's portrait is drawn, and a "Portrait drawn" box says the landscape follows approval, with focus on "Approve portrait"

  @REQ-882-2
  Scenario: Approve portrait draws the landscape from it
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "A rainy night" and press "Next" and then "Draw"
    And I press "Approve portrait" in the "Portrait drawn" box
    Then panel 1's landscape is drawn from its portrait, which is saved as approved

  @REQ-882-3
  Scenario: The landscape asks once, about its framing
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-frame" and press "Next" and then "Draw"
    And I press "Approve portrait" in the "Portrait drawn" box
    Then a "Landscape for panel 1" box asks one question about the framing, with its first answer picked and focused
    When I pick the next answer and press "Draw landscape"
    Then panel 1's landscape is drawn from its portrait, asked with that answer

  @REQ-882-4
  Scenario: Not now draws no landscape
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-frame" and press "Next" and then "Draw"
    And I press "Approve portrait" in the "Portrait drawn" box
    And I press "Not now" in the "Landscape for panel 1" box
    Then 1 image request was sent, for the portrait alone, and panel 1 has no landscape
    And panel 1's portrait is saved as approved

  @REQ-882-5
  Scenario: The landscape is checked against its portrait
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-review" and press "Next" and then "Draw"
    And I press "Approve portrait" in the "Looks right" box
    Then a "Looks right" box says the landscape was checked against the approved portrait, with focus on "Done"

  @REQ-882-6
  Scenario Outline: A portrait I turn down costs no landscape
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "mock-miss" and press "Next" and then "Draw"
    And I press "<answer>" in the "One thing is off" box
    Then <requests> image <sent>, for the portrait alone, and panel 1 has no landscape

    Examples:
      | answer                 | requests | sent              |
      | Keep it                | 1        | request was sent  |
      | Redraw with that fixed | 2        | requests were sent |

  @REQ-882-7
  Scenario: The Reader shows the portrait until the landscape is drawn
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "A rainy night" and press "Next" and then "Draw"
    And I press "Close" in the "Portrait drawn" box
    And I open the viewer on a landscape screen
    Then panel 1 shows its portrait image

  @REQ-882-8
  Scenario: Approve all draws the landscape of every portrait that waits
    Given I made a Pages comic from the article "https://example.com/article"
    When I draw panels 1 and 2 and close the check of each
    Then the status bar says 2 portraits wait for my approval
    When I press "Approve all" in the status bar
    Then panels 1 and 2 get their landscapes, each from its portrait, and both are saved as approved

  @REQ-882-9
  Scenario: With "Check after drawing" off, both images are drawn at once
    Given I made a Pages comic from the article "https://example.com/article"
    And I switched off "Check after drawing" in Settings, opened over the comic
    When I open Draw on panel 1, write "A rainy night" and press "Next" and then "Draw"
    Then panel 1's portrait and landscape are drawn in one request, and nothing waits for approval
