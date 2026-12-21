Feature: Page edit mode on a phone

  Page edit mode draws one page as readers see it. From 48em the canvas edits a page instead
  (#800), so until row 19 it is a phone's (docs/v2/ux-proposal.md, "Page edit mode").

  @REQ-721-3
  Scenario: On a phone, the page strip is Previous and Next
    Given I made a comic with 3 panels from the article "https://example.com/article"
    When I open page 2 in page edit mode on a phone
    Then it says "Page 2 of 3" between "Previous page" and "Next page"
    When I follow "Next page"
    Then page 3 is open in page edit mode, with no "Next page"

  @REQ-721-4
  Scenario: On a phone, a picked panel's inspector is a sheet that gives focus back
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode on a phone and pick panel 1 on the canvas
    Then the inspector is a sheet along the bottom of the screen
    When I close the inspector sheet
    Then focus is back on panel 1 on the canvas

  @REQ-869-1
  Scenario: Two panels side by side in the phone preview fit a 320 px phone
    Given I made a comic from the article "https://example.com/article"
    When I open page 1 in page edit mode on a 320 px wide phone and choose "2 side by side" with "Preview as" "Phone"
    Then the page doesn't scroll sideways
