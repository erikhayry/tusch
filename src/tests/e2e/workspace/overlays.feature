Feature: Overlays stand out from what is under them

  @REQ-993-1
  Scenario Outline: A dialog or sheet dims what is behind it by at least half
    Given my system asks for a <scheme> colour scheme
    And I made a comic from the article "https://example.com/article"
    When I open <overlay>
    Then what is behind it is dimmed by at least <percent> %

    Examples:
      | scheme | overlay                                     | percent |
      | light  | Settings over the comic                     | 50      |
      | dark   | Settings over the comic                     | 70      |
      | light  | the Pages list on a phone                   | 50      |
      | light  | the Redraw box of panel 1                   | 50      |
      | light  | panel 1's settings on a 900 px wide screen  | 50      |

  @REQ-993-2
  Scenario Outline: Pressing the dimmed area closes what is over it
    Given I made a comic from the article "https://example.com/article"
    When I open <overlay>
    And I press the dimmed area
    Then <result>

    Examples:
      | overlay                                    | result                                             |
      | the Redraw box of panel 1                  | the Redraw box closes, and nothing is drawn        |
      | panel 1's settings on a 900 px wide screen | the right panel closes, and focus is on panel 1    |

  @REQ-993-3
  Scenario: A phone's panel sheet has a clear edge and leaves the comic bright
    Given I made a comic from the article "https://example.com/article"
    When I open panel 1 on a phone
    Then its sheet has a handle and a shadow above it, and nothing is dimmed
