Feature: A picture drawn from the other shape keeps what is in it

  @REQ-1073-1
  Scenario: A landscape redrawn to match keeps what the portrait's redraw changed
    Given I made a Pages comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I redraw panel 1 with "Remove the window"
    And I press "Close" in the "Portrait drawn" box
    And I ask for the landscape to be redrawn to match
    Then the image request asks to draw the attached portrait again in the wider shape: keep what is in it, add nothing it lacks, and follow the picture where it differs from the scene

  @REQ-1073-2
  Scenario: Approve portrait draws the landscape from the approved picture
    Given I made a Pages comic from the article "https://example.com/article"
    When I open Draw on panel 1, write "Remove the window" and press "Next" and then "Draw"
    And I press "Approve portrait" in the "Portrait drawn" box
    Then the image request asks to draw the attached portrait again in the wider shape: keep what is in it, add nothing it lacks, and follow the picture where it differs from the scene

  @REQ-1073-3
  Scenario: A portrait drawn from a landscape keeps what is in it
    Given I made a comic from the article "https://example.com/article"
    And panel 1 has a "Landscape only" image and the comic is now "Portrait and landscape"
    When I open panel 1 and press "Create portrait image"
    Then the image request asks to draw the attached landscape again in the taller shape: keep what is in it, add nothing it lacks, and follow the picture where it differs from the scene

  @REQ-1073-4
  Scenario: The cover's other shape keeps what is in the cover
    Given I made a comic from the article "https://example.com/article"
    And I removed its landscape cover
    When I create the landscape cover
    Then the image request asks to draw the attached cover again in the wider shape: keep what is in it, add nothing it lacks, and follow the picture where it differs from the comic

  @REQ-1073-5
  Scenario: Redrawing the portrait alone is not told to copy the landscape
    Given I made a Pages comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I redraw panel 1 with "Remove the window"
    Then the image request attaches no picture to draw again and carries no such rule
