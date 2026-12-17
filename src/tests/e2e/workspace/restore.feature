Feature: Removing and restoring a panel image

  @REQ-017
  Scenario: A panel image can be removed
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I remove the image of panel 1
    Then panel 1 has no image and offers "Add Image" and "Upload"

  @REQ-176-2
  Scenario: Focus moves to "Add Image" after removing a panel image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I remove the image of panel 1
    Then focus is on "Add Image", and pressing Enter there makes a new image

  @REQ-048
  Scenario: A replaced panel image can be restored, one step back
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1
    Then it offers no "Restore previous"
    When I replace its image and reload the page
    Then it offers "Restore previous"
    When I replace its image again and restore the previous image
    Then the image from before the last replacement is back with both its variants, and nothing is left to restore
    And the files of the other two images are deleted

  @REQ-176-1
  Scenario: Focus moves to "Generate new image" after restoring a panel image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1, replace its image and restore the previous image
    Then the first image is back and focus is on "Generate new image"

  @REQ-049
  Scenario: Restoring a panel image drops the crops of the replaced image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1, replace its image and restore the previous image
    Then panel 1's crops are the first image's again, the replaced image's crop files are deleted, and every line shows a head

  @REQ-162-1
  Scenario: Dialogue heads show the crop from the current panel image
    Given I made a comic from the article "https://example.com/article"
    And I generated an image for panel 1
    When I open panel 1 and replace its image
    Then every head next to a line is a crop from the new image
